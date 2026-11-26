# Creative generation demo — image, carousel, Reel, caption and hashtags

**What this shows.** The application turns an approved strategy slot into a finished creative on this laptop:
- a 1080×1350 image, a 5-slide carousel, or a 1080×1920 H.264 Reel;
- a caption with hashtags, alt text and a tracking link;
- quality checks.

A person then approves or rejects the creative. No paid AI, design service or stock media is used.

| | |
|---|---|
| URL | http://localhost:3030/growth/calendar (produce) and http://localhost:3030/growth/studio (review). This is the disposable social copy, not the main demo on 3020. |
| Role | `admin@northstar.demo`, tenant admin of Northstar Digital Services (needs `social_growth.write` to produce and `social_growth.approve` to approve) |
| Data | Approved SAMPLE brand facts (services, themes and colours Navy #0B1F3A, Cyan #0E7490, White #FFFFFF) and strategy version 2 with five pillars |
| Results | `social-media-assets/` holds the files, `creative-generation-results.md`, `captions-and-hashtags.md` and `manifest.json`. Screenshots 10a–12c are in `screenshots/social-media/`. |

## Clicks and expected results

1. On **Strategy & calendar**, find an expendable slot (Mon 30 Nov Facebook, or the next one listed in `SOCIAL_MEDIA_DEMO.md`). Click **Produce creative**.
   - An image takes about 5 s, and a Reel about 25 s.
   - The slot shows "Now draft." and becomes **creative ready**: "Waiting for a person to approve the creative."
   - If any check or claim fails, it shows **needs review** with the reason instead.
2. Click **Brief** on the same slot to show the pillar, the approved facts the creative may use (with sources) and why they were chosen.
3. Open **Creative studio**. The card shows:
   - **Fixture (not live)**, `draft`, `passed`;
   - **Written by: Deterministic**;
   - the caption with hashtags and the tracking link;
   - alt text, caption checks and **Facts used** with sources;
   - per-asset checks (expand "Checks for image 1"), and "Not yet at a public https address".
4. Type a review note and click **Approve creative**, or **Reject**. (**Edit caption** also exists, but it was not exercised for this demo.)

## What was produced for the jury

The four creatives were produced through step 1 in the browser on Sat 21 Nov. Two were made on camera:
- the Fri 27 Nov Facebook image, which is still in review;
- the Reel's approval, also on camera.

| Creative | Slot | Pillar | Result |
|---|---|---|---|
| Facebook image "Automate Repetitive Business Tasks" | Mon 14 Dec, 14:00 IST | Workflow Automation | 1080×1350 JPEG, passed, approved |
| Instagram image "Turn Business Data Into Decisions" | Sat 12 Dec, 15:30 IST | Data Dashboards | 1080×1350 JPEG, passed, approved |
| Instagram carousel "Works With the Tools You Already Use" | Tue 1 Dec, 15:30 IST | AI for Business | 5 × 1080×1350 JPEG, passed, approved |
| Instagram Reel "Website Development" | Thu 26 Nov, 15:30 IST | Digital Transformation | 1080×1920 H.264 High 30 fps + AAC 48 kHz stereo (silent), 15.5 s, passed, approved on camera |
| Facebook image "Website Development" | Fri 27 Nov, 14:00 IST | Digital Transformation | passed, **left in review** for a live approval |

Independent checks were Pillow for every JPEG, `ffprobe`, a full `ffmpeg` decode (465 frames, no errors), audio level (−91 dB, silent) and playback in Chrome. All nine files have different SHA-256 hashes.

## How it works (for questions)

- **Planner** (`services/growth/planner.py`) picks the pillar, format and facts deterministically:
  - the pillar used least, never the same pillar twice in a row;
  - formats in cadence order;
  - the least recently used approved fact.
- **Copywriter** (`copywriter.py`):
  - With a configured model, the model writes the caption, but only from the brief's approved facts. The output is then checked for unsupported claims and review terms.
  - Without one (as here), a deterministic template writes it, and the creative records `generation: deterministic`.
- **Renderer** (`render.py`, Pillow) draws the template with the approved brand colours. It checks the WCAG contrast (≥ 4.5) and that no text is clipped.
- **Carousel** (`creative.py`, `_slides`): a title slide, up to 3 fact slides and a "Request a Demo" slide, so at most 5 slides.
- **Reel** (`video.py`, FFmpeg): the same slides at 1080×1920, 3.5 s each with 0.5 s crossfades and a slow push-in. It is H.264 High, yuv420p, 30 fps, faststart, with a silent AAC track.
- **Quality gates** (`assets.py`) check format, colour mode, dimensions, aspect ratio, file size, placeholder detection, provenance, clipped text, contrast, and the video codec, frame rate, duration and audio.
- **Claims** (`claims.py`): numbers, rankings, guarantees, "only", "certified" and similar words need an approved fact. The strategy's review terms (guarantee, best, #1, free, discount, price and others) always send the creative to a person.

## Live vs fixture

The rendering, checks, approval and storage are real and run live in the copy. Only the accounts are fixtures, and the captions are deterministic because no model is configured. Nothing is posted anywhere.

## Limitations

- The image button always reads "Learn more"; "Request a Demo" is in the caption and on the last carousel slide.
- Facebook uses the same 4:5 portrait card as Instagram.
- A single-sentence lead fact gives a headline-only card.
- The Reel has no music or voice.
- Media is served from `http://localhost:8032`, not a public HTTPS address.

## Fallback

If producing fails live, open the files in `social-media-assets/` or play `recording/social-media-and-ads-demo.mp4` from about 1:58 (live production), 2:35 (Reel), 2:50 (both images) and 2:58 (carousel).

## What not to click

- **Reject** on a creative you intend to show as approved.
- **Skip** on slots.
- Links in the older rehearsal creatives, which point at the main jury API on 8022.
