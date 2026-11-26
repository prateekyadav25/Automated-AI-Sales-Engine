# Creative generation results

All files in this folder were produced on Saturday 21 Nov 2026 in the disposable social copy (web 3030, API 8032). Each was made by clicking **Produce creative** on a calendar slot in the browser; nothing was generated outside the application. The files were then downloaded through the copy's public media endpoint (`/api/v1/public/media/{token}`) by `jury-demo/scripts/social-export.py`, which also writes `manifest.json`.

**Provenance.** Every asset is `rendered` and every creative has `generation: deterministic` with an empty model id.
- **Images and carousel slides:** the existing server-side template renderer (`apps/api/app/services/growth/render.py`, Pillow) drew them from the approved brand colours and approved facts.
- **Reel:** the existing FFmpeg builder (`apps/api/app/services/growth/video.py`) assembled it from the same slides.
- **Captions:** the deterministic copywriter wrote them, because the copy has no language model (`LLM_PROVIDER=mock`).

No paid AI, external design service, stock image or fixture image was used, and no renderer code was changed.

## Files

| File | What it is | Format | Size | Bytes | SHA-256 (first 16) |
|---|---|---|---|---|---|
| `facebook-post.jpg` | Facebook image, Workflow Automation | JPEG, RGB | 1080×1350 | 87,023 | 704f71c4581603ad |
| `instagram-post.jpg` | Instagram image, Data Dashboards | JPEG, RGB | 1080×1350 | 78,703 | a62c1903bf6b8e23 |
| `carousel-01.jpg` | Carousel slide 1 (title) | JPEG, RGB | 1080×1350 | 79,575 | b577fe5b1e0a7407 |
| `carousel-02.jpg` | Carousel slide 2 (fact) | JPEG, RGB | 1080×1350 | 110,849 | c84c22070dfaeabc |
| `carousel-03.jpg` | Carousel slide 3 (fact) | JPEG, RGB | 1080×1350 | 115,464 | 51ebf6b0635f70d7 |
| `carousel-04.jpg` | Carousel slide 4 (fact) | JPEG, RGB | 1080×1350 | 115,755 | a72d79d08bb1a91d |
| `carousel-05.jpg` | Carousel slide 5 (call to action) | JPEG, RGB | 1080×1350 | 66,086 | b65f2933f3e65f5c |
| `instagram-reel-cover.jpg` | Reel cover | JPEG, RGB | 1080×1920 | 75,481 | 9aa8616fa15b4d69 |
| `instagram-reel.mp4` | Instagram Reel | MP4, H.264 + AAC | 1080×1920 | 3,268,089 | 4c42c3a40d7869e7 |

The full hashes are in `manifest.json`. All nine hashes are different, and the Facebook and Instagram images are different designs with different headlines and pillars.

## Quality checks stored by the application

Every asset and caption passed. These are the checks the application ran itself when the creative was produced, as shown in the creative studio:
- **Images and slides:** JPEG format, RGB colour mode, expected dimensions, Instagram aspect ratio 0.8–1.91, file size, not a placeholder (luminance spread and colour count), provenance `rendered`, no clipped text, and contrast. Minimum contrast was 9.3–10.1 against the WCAG AA threshold of 4.5.
- **Reel:** MP4 container, H.264, yuv420p, 1080×1920 (9:16), 30 fps, 15.5 s (allowed 3–90 s), video bitrate 1.67 Mbit/s, AAC audio at 48 kHz in 2 channels, faststart (`ftyp moov free mdat`), and file size.
- **Captions:** present, within the platform length limit, hashtag count, and no placeholders.

## Independent verification

These checks ran outside the application, on this laptop:

| Check | Result |
|---|---|
| Pillow opens every JPEG | All 8 images open as JPEG in RGB at the sizes in the table |
| `ffprobe instagram-reel.mp4` | Video h264 (High), 1080×1920, yuv420p, 30/1 fps; audio aac (LC), 48,000 Hz, 2 channels; container mov/mp4; duration 15.5 s |
| Full decode: `ffmpeg -v error -i instagram-reel.mp4 -f null -` | Exit code 0, no errors; 465 video frames (15.5 s × 30 fps) |
| Audio level: `ffmpeg -af volumedetect` | Mean and maximum −91.0 dB. This is digital silence: the builder adds a silent AAC track (`anullsrc`) so the file always has an audio stream. There is no music or voice-over. |
| Frames at 1.5 s, 5.5 s, 9.5 s and 14.5 s | Slides 1, 2, 4 and 5 appear in order. See `screenshots/social-media/11e-reel-frames-1.5s-5.5s-9.5s-14.5s.jpg` |
| Playback in Google Chrome | Plays. The recording shows it, and the playback check confirmed the time advanced. |

## Review status (Part 6)

| Creative | Studio quality | Decision |
|---|---|---|
| Facebook image (Mon 14 Dec) | passed | Approved, then scheduled; the publish request was approved and the fixture gate stopped it |
| Instagram image (Sat 12 Dec) | passed | Approved (not scheduled) |
| Instagram carousel (Tue 1 Dec) | passed | Approved (not scheduled) |
| Instagram Reel (Thu 26 Nov) | passed | Approved on camera, scheduled, publish request approved; fixture gate stopped it |
| Facebook image (Fri 27 Nov), produced live on camera | passed | Left **in review** so the presenter can approve it live |

Only creatives that passed were approved. None needed review reasons, because their facts are approved and none contains a claim or a sensitive term. The rehearsal creative that does contain one (an older Facebook creative held for "free") is still in review in the copy and is shown in the main jury walkthrough.

## Known limitations (renderer behaviour, not changed tonight)

- **The image's button always reads "Learn more".** The template hard-codes this label. The strategy's call to action, "Request a Demo", appears in the caption and on the carousel's last slide.
- **Facebook also uses the 1080×1350 portrait card.** Facebook accepts 4:5 feed images; the renderer has a single portrait size for feed images.
- **Single-sentence facts give no body text.** When the lead fact is one sentence (as in both images), the card shows only the headline. The caption still carries the second fact.
- **Carousels have at most 5 slides.** That is a title slide, up to 3 fact slides and a call-to-action slide (`_slides` in `creative.py`). The 4–6 slide target is therefore met with 5.
- **The Reel is silent.** It has a valid audio stream but no music or narration.
- **Media URLs are local `http://localhost:8032`.** The studio labels each asset "Not yet at a public https address". Live publishing would need the media at a public HTTPS address, which Meta fetches.
