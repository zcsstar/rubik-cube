# Camera capture UX

The canonical pattern for capturing a cube's sticker state via the device
camera. Every cube size that gets a camera flow should follow this — the
UX is designed for kids and beginners who don't read instructions, and
deviating "because this size is different" defeats the point.

The pattern is implemented in
[`CameraCaptureFree.tsx`](../src/ui/components/CameraCapture/CameraCaptureFree.tsx)
and consumed via the dispatcher
[`CameraCapture.tsx`](../src/ui/components/CameraCapture/CameraCapture.tsx).
`CameraCaptureGuided.tsx` is the older scripted-sequence flow; it's kept
around only for 4×4 until the 4×4 solver lands. New work should follow
this doc, not the guided flow.

## Core principles

1. **Free order.** The user shoots the 6 faces in any order. No "now show
   me the white face" sequence — kids hold the cube however they're holding
   it and shoot what's in front of the camera. Which face it is, how it was
   turned and which colours were misread are worked out at the end.
2. **Visual over verbal.** Diagrams, swatches, and live previews beat text.
   The cross-net shows progress at a glance without anyone reading a
   sentence.
3. **Explicit confirmation, never auto-advance.** Every capture has a
   "Use this face" tap. Auto-advancing rushes users who want to glance at
   the preview, and a single mis-timed tap doesn't compound into a stuck
   sequence. (The original 3×3 flow had a 1.8 s auto-advance — kids
   universally found it too fast, and we removed it.)
4. **Recoverable at every stage.** Tap a face in the net to look at its photo
   again and retake it; the failure screen marks the photos to look at first;
   manual-edit escape hatch into `ColorInputNet` for the irreducible-failure
   case. The user should never feel "stuck and have to start over."
5. **No reading required for the happy path.** All required UI text is
   visible, but the flow should be completable by tapping the obvious big
   button each step.
6. **What is in the frame is what is read.** The colours come from the part
   of the picture inside the guide on the screen
   ([`videoBehind`](../src/core/cameraIntake/videoBehind.ts)), because that is
   what the user lined the cube up with. The preview shows that crop with the
   colour that was read on top of each sticker.

## Component anatomy

```
┌─────────────────────────────────────────────┐
│  title · progress counter · close (X)       │ <- compact top bar
├─────────────────────────────────────────────┤
│                                             │
│         live camera video                   │
│         with framing grid overlay           │ <- size×size grid lines
│                                             │
│         (or photo preview,                  │
│          or "piecing together" spinner,     │
│          or "which one is your cube?",      │
│          or error overlay)                  │
│                                             │
├─────────────────────────────────────────────┤
│  cross-net of the six photos                │ <- shown live + preview
│  action buttons                             │
└─────────────────────────────────────────────┘
```

A slot of the net is only a place for a photo: it says nothing about where
the face belongs on the cube.

### Stages (`Stage` state machine)

| Stage         | Shown to user                                                        |
|---------------|----------------------------------------------------------------------|
| `init`        | The camera is starting. The controls are already there; “Starting the camera…” only after 0.8 s. |
| `denied`      | No access to the camera: how to allow it. Paint my cube · Cancel.    |
| `unsupported` | No camera here. Paint my cube · Cancel.                              |
| `failed`      | It didn't start (in use, too slow). Try again · Paint my cube · Cancel. |
| `live`        | Video + framing grid + Capture button. Net at the bottom.            |
| `preview`     | A photo with the colours read from it. Tap a sticker to correct it.  |
| `resolving`   | Spinner while the photos are put together. Mostly well under 0.5 s.  |
| `choose`      | The photos fit more than one cube: tap yours (`WhichCube`).          |
| `error`       | The photos fit no cube. What is wrong, the photos to look at first (marked), manual-edit escape. |

Coming back to the app starts the camera again (a phone takes it away from an
app in the background), and gets out of `denied` once access was allowed.

### Bottom action row

| State                     | Actions                                             |
|---------------------------|-----------------------------------------------------|
| `live`, not all 6 taken   | **Capture** (primary) · switch camera               |
| `live`, all 6 taken       | **Solve this cube** (emerald) — puts them together  |
| `preview`                 | Retake · **Use this face**                          |

### After the camera

The solution comes right up; there is no page to confirm the cube on. Only when
the result is in doubt (`isCertain` says no: three or more stickers were read
differently, or were close calls) does the user get the sticker net
(`ColorInputNet`) first, with those stickers marked. Up to two are settled by
the rest of the cube, as cubes differ in at least three stickers. Of 5,119
simulated scans of random 3×3 cubes (even to very poor light, some with a logo
on the white centre), 3,480 went straight through and none of those was wrong.
In ordinary light it is nine in ten.

For the rare miss, the picture of the user's own cube has **Colours wrong?** in
its corner. It opens the same net with the cube as it is on screen at that
moment, so it also works halfway through the solution.

## Size-specific differences

The flow is the same for every size. Only two things differ:

| Concern                 | 3×3 (centred sizes)                      | 2×2 (no centre)                              |
|-------------------------|------------------------------------------|----------------------------------------------|
| How the result is held  | White centre on top, green in front      | White-red-green corner facing you, white up  |
| `WhichCube` says so     | `camera.which.front3` / `back3`          | `camera.which.front2` / `back2`              |

## Decoder contract

The capture component is dumb; [`decodeScan`](../src/core/cameraIntake/decodeScan.ts)
does the work. It gets the six photos as measured colours (not letters) plus
the stickers the user corrected, and looks for the real cube that explains
them best: every corner and edge there once, in an arrangement that turning
can solve. So a misread sticker is put right instead of failing the scan, and
a cube that can't be solved never reaches the solver.

```typescript
type ScanResult =
  | { ok: true; cubes: { facelets: string; unsure: number[] }[] }
  | { ok: false; reason: 'same_face' | 'misread' | ReachabilityProblem; faces: number[]; facelets: string };
```

- **More than one cube** is normal for a cube a few turns from solved: after
  one turn of the right side, the same six photos also show a turned left
  side. No retake can tell those apart, so the user picks.
- **`unsure`** are the stickers that were read differently or were a close
  call. The net marks them. `isCertain` goes by how many there are.
- **`faces`** are the photos to look at first; **`facelets`** is what the
  camera read, for the manual-edit escape.

## Implementation rules

- **Don't add a "Skip"/"Next" auto-advance.** It will be wrong for some
  users. Explicit confirmation is correct.
- **Don't put orientation hints in the camera UI.** The whole point of
  the decoder is that the user doesn't have to hold the cube any
  specific way. If something looks like it wants an orientation hint, the
  decoder isn't doing its job. (`WhichCube` is the one exception: there the
  cube has to be held as shown to compare it.)
- **A retake keeps the old photo until there is a new one.**
- **Wait for [`nextPaint()`](../src/ui/nextPaint.ts) before calling the
  decoder** so the spinner actually paints. The decoder is synchronous and
  CPU-bound; without the wait the spinner never reaches the screen.
- **Test with real photos' colours.** Phone cameras show orange as a reddish
  hue (12–15°) and everything darker than the WCA colours;
  [`stickerColor.ts`](../src/core/colorRecognition/stickerColor.ts) compares
  hue and saturation and leaves brightness out.
- **Lock body scroll on mount** (`document.body.style.overflow = 'hidden'`).
  Without it iOS lets scroll bleed through the fullscreen overlay.
- **Tapping a sticker in the preview goes to the next colour** (URFDLB
  order), the centre included. The decoder takes corrected stickers as
  certain.

## Adding a new size to the free flow

To extend `CameraCaptureFree` to a new cube size:

1. Teach `decodeScan` the size: which stickers make up its corners, edges
   and centres (`cube/pieces.ts`), and what "turning can solve it" means.
   Add unit tests covering solved, nearly solved and scrambled cubes with
   the photos turned and shuffled, misread stickers, a face shot twice.
2. Pick how the result is held: does this size have *fixed* face centres?
   If yes, as a 3×3. If no (movable centres or no centres at all), as a 2×2.
3. Plumb the size through `CameraCaptureFree`'s `size: 2 | 3` prop type.
   Update the dispatcher (`CameraCapture.tsx`) to route the new size to
   `CameraCaptureFree`.
4. Check the framing grid (`width: 'min(70vw, …)'` works for 2×2 and 3×3 at
   typical phone sizes; larger cubes may need adjusting) and the size of the
   cells in the net.

Avoid adding a new "guided" mode for a new size. The free flow is the
canonical UX; if a size doesn't fit, the *decoder* needs more work, not
the UI.
