# Offline backup checklist — presentation pack (about 66 MB)

The pack lets you present from a USB drive or a second laptop with **no Docker, no network and no credentials**: the slides' notes, the two recordings, the rendered creatives and the verified screenshots. Every file below was checked on 22 Nov 2026: the images open, and the videos decode with zero errors and play in Chrome (`screenshots/final-check/results.json`).

## What to copy

| Copy | Size | Why |
|---|---|---|
| `FINAL_PRESENTATION_SEQUENCE.md` | small | The 15-minute script |
| `PRESENTATION_OUTLINE.md`, `JURY_QA.md` | small | Slides, speaker notes, prepared answers |
| `DEMO_WALKTHROUGH.md`, `DEMO_READINESS.md` | small | Main demo detail |
| `SOCIAL_MEDIA_DEMO.md`, `CREATIVE_GENERATION_DEMO.md`, `META_ADS_DEMO.md`, `SOCIAL_MEDIA_READINESS.md` | small | Social demo detail |
| `recording/jury-walkthrough.mp4` | 23.1 MB | Main demo, 10:11 |
| `recording/social-media-and-ads-demo.mp4` | 22.2 MB | Social and ads demo, 6:02 |
| `social-media-assets/` (14 files) | 3.9 MB | Facebook and Instagram images, 5 carousel slides, Reel, captions, Meta test results, manifest |
| `screenshots/final/` (21) | 2.8 MB | Main demo screens |
| `screenshots/creatives/` (4) | 2.5 MB | Main demo image and Reel |
| `screenshots/social-media/` (39) | 5.9 MB | Social demo steps |
| `screenshots/final-check/` (42) | 5.6 MB | Today's read-only check of all 40 pages |

## Do not copy

- `DEMO_START.md`, `docker-compose.*.yml`, `check-jury-demo.ps1`, `scripts/`, `fixtures/`: they contain the demo sign-in password and local service keys.
- `C:\Users\pc\Downloads\Website\jury-backups\`: database dumps with password hashes and roles.
- The repository `.env` or anything under `apps/`.
- The raw `*-raw.webm` files (81 MB, unedited masters), `recording/dry-run/`, `recording/social-dry-run/`, `recording/frames/` and `screenshots/verify/`. These are rehearsal material, not needed to present.

## Copy commands (PowerShell)

Set `$dest` to your USB drive or backup folder, then paste the rest.

```powershell
$dest = "E:\AGRAYIAN-Jury"                       # change to your drive
$src  = "C:\Users\pc\Downloads\Website\Sales engine\jury-demo"
robocopy $src $dest FINAL_PRESENTATION_SEQUENCE.md PRESENTATION_OUTLINE.md JURY_QA.md DEMO_WALKTHROUGH.md DEMO_READINESS.md SOCIAL_MEDIA_DEMO.md CREATIVE_GENERATION_DEMO.md META_ADS_DEMO.md SOCIAL_MEDIA_READINESS.md OFFLINE_BACKUP_CHECKLIST.md
robocopy "$src\recording" "$dest\recording" jury-walkthrough.mp4 social-media-and-ads-demo.mp4
foreach ($folder in "social-media-assets","screenshots\final","screenshots\creatives","screenshots\social-media","screenshots\final-check") {
  robocopy "$src\$folder" "$dest\$folder" /E
}
```

Robocopy exit codes 0–7 mean success; 8 or higher means a copy failed.

## Verify the copy

```powershell
Get-FileHash "$dest\recording\jury-walkthrough.mp4", "$dest\recording\social-media-and-ads-demo.mp4", "$dest\social-media-assets\instagram-reel.mp4" -Algorithm SHA256 | Format-Table Hash, Path -AutoSize
```

Expected hashes (SHA-256):

| File | Hash |
|---|---|
| `jury-walkthrough.mp4` | `10E543DB55A1CA850DE3FE48B0EC8A8ADC29C973AEE042D2C2EDDA17893FBE33` |
| `social-media-and-ads-demo.mp4` | `C79089C1472AA9345438E4673CA95F06938BA8411CCC8958798D059974F6701A` |
| `instagram-reel.mp4` | `4C42C3A40D7869E71F01F176B082335FC980BB354718A462FE84F5159BDE1F01` |

The image hashes are listed in `social-media-assets/manifest.json`.

## Checklist

- [ ] Copy commands finished with exit codes below 8.
- [ ] The three video hashes match the table.
- [ ] On the presentation laptop, `jury-walkthrough.mp4` plays from the start and from 9:50.
- [ ] `social-media-and-ads-demo.mp4` plays from the start and from 5:40.
- [ ] `instagram-reel.mp4` plays (15.5 s, vertical).
- [ ] `facebook-post.jpg`, `instagram-post.jpg` and `carousel-01.jpg` to `carousel-05.jpg` open.
- [ ] `FINAL_PRESENTATION_SEQUENCE.md` opens, and its fallback timecodes match the recordings.
- [ ] The copy contains no `DEMO_START.md`, `.env`, compose file, script or backup folder.
- [ ] Optional: a second copy on another drive or a cloud folder you control.
