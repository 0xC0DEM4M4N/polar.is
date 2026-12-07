export interface UserProfile {
  name: string;
  /** "preset:<id>", "photo", "initial", or a legacy emoji. */
  avatar: string;
  /** Bumped on each photo upload, to bust the image cache. */
  photoVersion?: number;
  colorFrom: string;
  colorTo: string;
  heightCm?: number;
  targetWeightKg?: number;
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthState {
  loggedIn: boolean;
  user?: string | null;
  userId?: string | null;
  profile?: UserProfile | null;
}
