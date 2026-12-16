/** The lit table: one table of the shared-seats lattice lit, the rest fading out round it. */
export const LIT_TABLE = '/brand/kith-lit-table-auto.svg'

/**
 * With no hero image, the art is the lit table, at room scale on the right.
 * With one, the organiser's picture is the art and this stays out.
 */
export function TableMotif() {
  return <img className="logo-art" src={LIT_TABLE} alt="" aria-hidden="true" />
}
