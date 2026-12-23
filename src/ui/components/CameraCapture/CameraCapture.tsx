import type { CubeSize } from '@core/cube/ICube';
import type { ScannedCube } from '@core/cameraIntake/decodeScan';
import { CameraCaptureFree } from './CameraCaptureFree';
import { CameraCaptureGuided } from './CameraCaptureGuided';

export interface CameraCaptureProps {
  size: CubeSize;
  /** Called once with the cube, its facelets in URFDLB order. */
  onComplete: (cube: ScannedCube) => void;
  /** Called instead when the user should look the cube over first. It may not even be a real one. */
  onCheck: (cube: ScannedCube) => void;
  onCancel: () => void;
  /** The user would rather paint the stickers (offered when there is no camera). */
  onPaint: () => void;
}

/**
 * Dispatcher: 2×2 and 3×3 cubes are shot in any order and any way up, and
 * decodeScan works out how the faces go together (no scripted sequence —
 * better for kids / beginners). 4×4 keeps the original guided flow until a 4×4
 * solver lands; capturing a 4×4 without a solver to consume it has no
 * downstream payoff today, so decoding one is deferred.
 */
export function CameraCapture({ size, onCheck, onCancel, ...rest }: CameraCaptureProps) {
  if (size === 2 || size === 3) {
    return <CameraCaptureFree size={size} onCheck={onCheck} onCancel={onCancel} {...rest} />;
  }
  return (
    <CameraCaptureGuided
      size={size}
      onComplete={(facelets) => onCheck({ facelets, unsure: [] })}
      onCancel={onCancel}
    />
  );
}
