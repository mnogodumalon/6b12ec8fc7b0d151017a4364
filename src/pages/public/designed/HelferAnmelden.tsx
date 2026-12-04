// Generated from the plan — the page „helfer-anmelden“: its workings are the hook, its look the block list.
import { DesignedPage, type BlockDrawers } from '@/components/public/DesignedPage';
import { DesignedEntry } from '@/components/public/DesignedEntry';
import { PAGE_BLOCKS } from '@/config/designs';
import { useHelferAnmeldenPage } from '@/lib/journey/pages/HelferAnmelden';

// the drawers of the block types this page has — nothing else is loaded with it
const DRAW = { entry: DesignedEntry } as unknown as BlockDrawers;

export default function HelferAnmelden() {
  return <DesignedPage slug="helfer-anmelden" blocks={PAGE_BLOCKS['helfer-anmelden']} page={useHelferAnmeldenPage()} draw={DRAW} />;
}
