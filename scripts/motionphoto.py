#!/usr/bin/env python3
"""
motionphoto.py — Single-file converter: video → Motion / Live Photo

 Author: Shanev

Supports:
  • Android Motion Photo   → 1 file  (*MP.jpg)
  • iPhone Live Photo      → 2 file  (.jpg + .mov)
  • Both                   → generate keduanya

Cocok untuk Termux / Linux / Windows (hanya butuh ffmpeg).

Usage:
  python motionphoto.py video.mp4
  python motionphoto.py video.mp4 -t android
  python motionphoto.py video.mp4 -t iphone
  python motionphoto.py video.mp4 -t both -o hasil/
  python motionphoto.py video.mp4 --start 1.5 --duration 2.8 --cover 1.8 --mute
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def run(cmd: list[str], **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kwargs)


def check_ffmpeg() -> str:
    path = shutil.which("ffmpeg")
    if not path:
        print("Error: ffmpeg tidak ditemukan.", file=sys.stderr)
        print("  Termux : pkg install ffmpeg", file=sys.stderr)
        print("  Ubuntu : sudo apt install ffmpeg", file=sys.stderr)
        sys.exit(1)
    return path


def extract_cover(ffmpeg: str, video: Path, cover_time: float, out_jpg: Path) -> None:
    run([
        ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{cover_time:.3f}",
        "-i", str(video),
        "-frames:v", "1",
        "-q:v", "2",
        str(out_jpg),
    ])


def extract_video_clip(
    ffmpeg: str,
    video: Path,
    start: float,
    duration: float,
    out_path: Path,
    *,
    mute: bool = False,
    for_iphone: bool = False,
) -> None:
    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
        "-ss", f"{start:.3f}",
        "-i", str(video),
        "-t", f"{duration:.3f}",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-pix_fmt", "yuv420p",
        "-r", "30",
    ]

    if for_iphone:
        cmd += ["-f", "mov", "-movflags", "+faststart"]
    else:
        cmd += ["-movflags", "+faststart"]

    if mute:
        cmd += ["-an"]
    else:
        cmd += ["-c:a", "aac", "-b:a", "128k", "-ac", "2"]

    cmd.append(str(out_path))
    run(cmd)


def build_motion_xmp(video_size: int, presentation_us: int) -> bytes:
    xmp = f'''<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe XMP Core">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:Camera="http://ns.google.com/photos/1.0/camera/"
    xmlns:Container="http://ns.google.com/photos/1.0/container/"
    xmlns:Item="http://ns.google.com/photos/1.0/container/item/"
    Camera:MotionPhoto="1"
    Camera:MotionPhotoVersion="1"
    Camera:MotionPhotoPresentationTimestampUs="{presentation_us}">
   <Container:Directory>
    <rdf:Seq>
     <rdf:li rdf:parseType="Resource">
      <Container:Item
       Item:Mime="image/jpeg"
       Item:Semantic="Primary"
       Item:Length="0"
       Item:Padding="0"/>
     </rdf:li>
     <rdf:li rdf:parseType="Resource">
      <Container:Item
       Item:Mime="video/mp4"
       Item:Semantic="MotionPhoto"
       Item:Length="{video_size}"
       Item:Padding="0"/>
     </rdf:li>
    </rdf:Seq>
   </Container:Directory>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>'''
    return xmp.encode("utf-8")


def insert_xmp_into_jpeg(jpeg_data: bytes, xmp_packet: bytes) -> bytes:
    if not jpeg_data.startswith(b"\xff\xd8"):
        raise ValueError("Bukan file JPEG valid")
    ns = b"http://ns.adobe.com/xap/1.0/\x00"
    payload = ns + xmp_packet
    length = len(payload) + 2
    app1 = b"\xff\xe1" + length.to_bytes(2, "big") + payload
    return jpeg_data[:2] + app1 + jpeg_data[2:]


def create_android_motion_photo(
    jpeg_path: Path,
    mp4_path: Path,
    output_path: Path,
    presentation_us: int,
) -> None:
    jpeg = jpeg_path.read_bytes()
    video = mp4_path.read_bytes()
    xmp = build_motion_xmp(len(video), presentation_us)
    combined = insert_xmp_into_jpeg(jpeg, xmp) + video
    output_path.write_bytes(combined)


def create_iphone_pair(
    jpeg_path: Path,
    mov_path: Path,
    out_jpg: Path,
    out_mov: Path,
) -> None:
    shutil.copy2(jpeg_path, out_jpg)
    shutil.copy2(mov_path, out_mov)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Convert video → Android Motion Photo / iPhone Live Photo",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("input", type=Path, help="File video input")
    parser.add_argument("-o", "--output", type=Path, default=None,
                        help="Folder atau nama file output (default: folder saat ini)")
    parser.add_argument("-t", "--target", choices=["android", "iphone", "both"],
                        default="android",
                        help="Target format (default: android)")
    parser.add_argument("--start", type=float, default=0.0, help="Waktu mulai (detik)")
    parser.add_argument("--duration", type=float, default=3.0, help="Durasi clip (detik)")
    parser.add_argument("--cover", type=float, default=None,
                        help="Waktu cover frame relatif terhadap start (default: tengah)")
    parser.add_argument("--mute", action="store_true", help="Hilangkan suara")
    args = parser.parse_args()

    video = args.input
    if not video.is_file():
        print(f"Error: file tidak ditemukan → {video}", file=sys.stderr)
        sys.exit(1)

    ffmpeg = check_ffmpeg()

    start = max(0.0, args.start)
    duration = max(0.5, min(args.duration, 10.0))
    if args.cover is None:
        cover_rel = duration / 2.0
    else:
        cover_rel = max(0.0, min(args.cover, duration))
    absolute_cover = start + cover_rel
    presentation_us = int(cover_rel * 1_000_000)

    if args.output is None:
        out_dir = Path(".")
        base = video.stem
    elif args.output.suffix.lower() in {".jpg", ".jpeg", ".mov", ".mp4"}:
        out_dir = args.output.parent
        base = args.output.stem
        if base.upper().endswith("MP"):
            base = base[:-2]
    else:
        out_dir = args.output
        base = video.stem

    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"Input     : {video}")
    print(f"Target    : {args.target}")
    print(f"Start     : {start:.2f}s | Duration: {duration:.2f}s | Cover: {absolute_cover:.2f}s")
    print(f"Output dir: {out_dir.resolve()}")
    print()

    with tempfile.TemporaryDirectory(prefix="motionphoto_") as tmp:
        tmpdir = Path(tmp)
        cover_jpg = tmpdir / "cover.jpg"
        clip_mp4 = tmpdir / "clip.mp4"
        clip_mov = tmpdir / "clip.mov"

        print("→ Extract cover frame...")
        extract_cover(ffmpeg, video, absolute_cover, cover_jpg)

        if args.target in ("android", "both"):
            print("→ Extract video clip (Android)...")
            extract_video_clip(ffmpeg, video, start, duration, clip_mp4, mute=args.mute)

            android_out = out_dir / f"{base}MP.jpg"
            print(f"→ Build Android Motion Photo → {android_out.name}")
            create_android_motion_photo(cover_jpg, clip_mp4, android_out, presentation_us)
            size = android_out.stat().st_size / (1024 * 1024)
            print(f"   Selesai: {android_out} ({size:.2f} MB)")

        if args.target in ("iphone", "both"):
            print("→ Extract video clip (iPhone)...")
            extract_video_clip(ffmpeg, video, start, duration, clip_mov,
                               mute=args.mute, for_iphone=True)

            iphone_jpg = out_dir / f"{base}.jpg"
            iphone_mov = out_dir / f"{base}.mov"
            print(f"→ Build iPhone pair → {iphone_jpg.name} + {iphone_mov.name}")
            create_iphone_pair(cover_jpg, clip_mov, iphone_jpg, iphone_mov)
            print(f"   Selesai: {iphone_jpg} + {iphone_mov}")

    print()
    print("Selesai.")


if __name__ == "__main__":
    main()
