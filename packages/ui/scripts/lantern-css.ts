// Writes themes/lantern.css from src/lantern.ts, the one source of Lantern's
// values. A test fails when the committed file differs: run this, then commit.
import { join } from 'node:path'
import { lanternCss } from '../src/lantern'

await Bun.write(join(import.meta.dir, '../themes/lantern.css'), lanternCss())
