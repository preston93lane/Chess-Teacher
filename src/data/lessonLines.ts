/**
 * Forcing follow-ups for lesson tasks: after finding the key move you also
 * play the rest of the line (the reply comes automatically), so the point of
 * the move is shown on the board, not just described.
 * Keys are `${lessonId}#${index}` (step index on the Learn path, section index
 * in the other lessons). Lines start with the key move and end on your move.
 * Generated with Stockfish (depth 18) and the endgame tablebase, then chosen
 * by hand; the tests check every line is legal.
 */
export const PATH_LINES: Record<string, string[]> = {
  'n1-3#1': ['e5', 'Nh7', 'exd6'],
  'n2-1#1': ['d5', 'Kd7', 'dxc6+'],
  'n2-2#1': ['Re1', 'Qxe1+', 'Kxe1'],
  'b4-3#1': ['g6', 'Qf3', 'Nf6'],
  'i5-1#1': ['Rd4', 'Ke6', 'Kc7', 'Rc2+', 'Kb6', 'Rb2+', 'Kc6', 'Rc2+', 'Kb5', 'Rb2+', 'Rb4'],
};

export const TRACK_LINES: Record<string, string[]> = {
  'calculation#0': ['Nxe5', 'dxe5', 'Qxg4'],
  'calculation#1': ['Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Bxd2+'],
  'eg-queen-vs-pawn#0': ['Qh2+', 'Ke1', 'Qh1+', 'Ke2', 'Qe4+'],
  'eg-pawn-races#0': ['a7', 'h2', 'a8=Q', 'h1=Q', 'Qxh1'],
  'mates-1#2': ['Nf7+', 'Kg8', 'Nh6+', 'Kh8', 'Qg8+', 'Rxg8', 'Nf7#'],
  'mates-2#2': ['Bxf7+', 'Ke7', 'Nd5#'],
  'attack-king#0': ['Bxh7+', 'Kxh7', 'Ng5+'],
  'attack-king#1': ['Bxh7+', 'Kxh7', 'Qxh5+'],
};
