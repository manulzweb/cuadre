import { SetMetadata } from '@nestjs/common';
import {
  FEATURE_FLAG_KEY,
  type FeatureFlagName,
} from './feature-flag.types.js';

/** Requires the tenant to have the selected paid/operational capability enabled. */
export const RequireFeature = (flag: FeatureFlagName) =>
  SetMetadata(FEATURE_FLAG_KEY, [flag]);
