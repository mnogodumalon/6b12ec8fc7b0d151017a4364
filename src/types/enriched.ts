import type { Helferanmeldungen } from './app';

export type EnrichedHelferanmeldungen = Helferanmeldungen & {
  fruehere_anmeldungName: string;
  schichtName: string;
};
