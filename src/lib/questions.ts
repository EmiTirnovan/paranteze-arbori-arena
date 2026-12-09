export type QuestionKind =
  | 'tree-to-expr'
  | 'grow-tree'
  | 'expr-property'
  | 'bug-fix'
  | 'builder';

export interface Question {
  id: string;
  kind: QuestionKind;
  badge: string;
  prompt: string;
  /** Tree to display in SVG (if visual) */
  treeExpr?: string;
  /** Nodes to highlight in warm amber (e.g. newly added nodes) */
  highlightNodes?: string[];
  /** Previous expression shown in grow-tree rounds */
  prevExpr?: string;
  /** Monospace expression shown as text-only prompt (for expr-property / bug-fix) */
  displayExpr?: string;
  /** Multiple choice options (4 choices) for non-builder questions */
  options?: string[];
  /** Correct option index (for MC) OR exact canonical expression (for builder) */
  correctIndex?: number;
  correctExpr?: string;
  /** Tokens shown on the mobile tap-keypad for builder questions */
  keypadNodes?: string[];
  explanation: string;
  /** Optional: tree to show during reveal if hidden during question */
  revealTreeExpr?: string;
}

export const ALL_QUESTIONS: Question[] = [
  // 1. Warmup: simple left vs right
  {
    id: 'q1',
    kind: 'tree-to-expr',
    badge: 'Încălzire · Desen → Text',
    prompt: 'Care este reprezentarea parantezată corectă pentru acest arbore?',
    treeExpr: '7(3,-)',
    options: ['7(-,3)', '7(3,-)', '7(3)', '7(3(-,-),-)'],
    correctIndex: 1,
    explanation: 'Nodul 3 este fiu STÂNG al lui 7, iar fiul drept lipsește → îl marcăm cu "-" : 7(3,-).',
  },
  // 2. Growing step 1 -> 2
  {
    id: 'q2',
    kind: 'grow-tree',
    badge: 'Arborele crește · +1 nod',
    prompt: 'Am adăugat nodul portocaliu 9. Cum devine expresia acum?',
    prevExpr: '7(3,-)',
    treeExpr: '7(3,9)',
    highlightNodes: ['9'],
    options: ['7(3(-,9),-)', '7(3(9,-),-)', '7(3,9)', '7(3,-,9)'],
    correctIndex: 2,
    explanation: '9 a intrat ca fiu drept al lui 7, înlocuind exact semnul "-" — fără nicio paranteză nouă!',
  },
  // 3. Classic asymmetric 5-node tree
  {
    id: 'q3',
    kind: 'tree-to-expr',
    badge: 'Desen → Text',
    prompt: 'Alege expresia parantezată care descrie exact arborele de mai jos:',
    treeExpr: '1(2(-,4),3(5,-))',
    options: [
      '1(2(4,-),3(-,5))',
      '1(2(-,4),3(5,-))',
      '1(2(-,4),3(-,5))',
      '1(2(4,-),3(5,-))',
    ],
    correctIndex: 1,
    explanation: '4 este fiu DREPT al lui 2 → 2(-,4), iar 5 este fiu STÂNG al lui 3 → 3(5,-).',
  },
  // 4. Reverse decoding (text only -> property)
  {
    id: 'q4',
    kind: 'expr-property',
    badge: 'Decodificare rapidă',
    prompt: 'Privește expresia de mai jos. Care sunt TOATE frunzele arborelui?',
    displayExpr: 'A(B(D,-),C(-,E))',
    revealTreeExpr: 'A(B(D,-),C(-,E))',
    options: ['B și C', 'D și E', 'B, D și E', 'A, D și E'],
    correctIndex: 1,
    explanation: 'Frunzele sunt nodurile care nu deschid paranteze după ele: doar D și E!',
  },
  // 5. Bug-fix round
  {
    id: 'q5',
    kind: 'bug-fix',
    badge: 'Vânătoare de bug-uri',
    prompt: 'Un coleg a scris expresia greșită de mai jos pentru acest arbore. Ce este greșit?',
    treeExpr: '4(2(1,-),6)',
    displayExpr: '4(2(1),6(-,-))',
    options: [
      'Lipsește "-" la 2(1) și 6 nu trebuie să aibă (-,-)',
      'Nodul 1 trebuia pus pe dreapta: 2(-,1)',
      'Lipsește o paranteză închisă la final',
      'Expresia colegului este de fapt corectă',
    ],
    correctIndex: 0,
    explanation: 'Corect este 4(2(1,-),6): trebuie să indicăm cu "-" că 2 nu are fiu drept, iar frunza 6 nu deschide paranteze.',
  },
  // 6. Growing tree level up!
  {
    id: 'q6',
    kind: 'grow-tree',
    badge: 'Arborele crește · +2 noduri',
    prompt: 'Pornești de la 8(4,12). Au apărut nodurile 2 și 15. Care e noua expresie?',
    prevExpr: '8(4,12)',
    treeExpr: '8(4(2,-),12(-,15))',
    highlightNodes: ['2', '15'],
    options: [
      '8(4(-,2),12(15,-))',
      '8(4(2,-),12(15,-))',
      '8(4(2),12(15))',
      '8(4(2,-),12(-,15))',
    ],
    correctIndex: 3,
    explanation: '2 este fiu stâng al lui 4 → 4(2,-), iar 15 este fiu drept al lui 12 → 12(-,15).',
  },
  // 7. Reverse decoding -> parent/child relation
  {
    id: 'q7',
    kind: 'expr-property',
    badge: 'Decodificare rapidă',
    prompt: 'În arborele de mai jos, ce este nodul 9 pentru nodul 6?',
    displayExpr: '5(3(-,6(9,-)),8)',
    revealTreeExpr: '5(3(-,6(9,-)),8)',
    options: [
      'Fiu drept al lui 6',
      'Frate cu 6 (ambii fii ai lui 3)',
      'Fiu stâng al lui 6',
      'Fiu stâng al lui 8',
    ],
    correctIndex: 2,
    explanation: 'Subarborele lui 6 este 6(9,-), deci 9 se află înainte de virgulă → fiu STÂNG al lui 6!',
  },
  // 8. Boss Builder #1 (interactive tap keypad!)
  {
    id: 'q8',
    kind: 'builder',
    badge: 'RUNDA BOSS · Construiește tu!',
    prompt: 'Apasă pe butoane ca să scrii expresia parantezată pentru acest arbore:',
    treeExpr: '5(2(-,4),8)',
    correctExpr: '5(2(-,4),8)',
    keypadNodes: ['5', '2', '4', '8'],
    explanation: 'Rădăcina 5 are stâng 2(-,4) și drept frunza 8 → 5(2(-,4),8).',
  },
  // 9. Parentheses counting trick!
  {
    id: 'q9',
    kind: 'expr-property',
    badge: 'Truc de verificare',
    prompt: 'Câte perechi de paranteze "( )" are reprezentarea acestui arbore?',
    treeExpr: '10(5(2,7),15(-,20(18,-)))',
    options: ['3 perechi', '4 perechi', '5 perechi', '8 perechi'],
    correctIndex: 1,
    explanation: 'Numărul de perechi de paranteze = numărul nodurilor interne (ne-frunze): 10, 5, 15 și 20 → exact 4 perechi!',
  },
  // 10. Growing tree chain (zigzag)
  {
    id: 'q10',
    kind: 'grow-tree',
    badge: 'Arborele crește · Zig-zag!',
    prompt: 'Am extins arborele cu nodul 6 (fiu stâng al lui 4). Ce obținem?',
    prevExpr: '1(-,2(-,4))',
    treeExpr: '1(-,2(-,4(6,-)))',
    highlightNodes: ['6'],
    options: [
      '1(-,2(-,4(-,6)))',
      '1(-,2(4(6,-),-))',
      '1(-,2(-,4(6,-)))',
      '1(-,2(-,4(6,-))',
    ],
    correctIndex: 2,
    explanation: 'Înlocuim frunza 4 cu 4(6,-) și păstrăm cele 3 paranteze închise la final: 1(-,2(-,4(6,-))).',
  },
  // 11. Reverse decoding: RSD order!
  {
    id: 'q11',
    kind: 'expr-property',
    badge: 'Conexiune RSD',
    prompt: 'Care este parcurgerea RSD (preordine) a arborelui dat mai jos?',
    displayExpr: 'M(A(-,C),T(R,Z))',
    revealTreeExpr: 'M(A(-,C),T(R,Z))',
    options: [
      'A, C, M, R, T, Z',
      'C, A, R, Z, T, M',
      'M, A, T, C, R, Z',
      'M, A, C, T, R, Z',
    ],
    correctIndex: 3,
    explanation: 'Dacă citești nodurile din expresia parantezată de la stânga la dreapta, obții direct RSD: M, A, C, T, R, Z!',
  },
  // 12. Boss Builder #2 (Final challenge!)
  {
    id: 'q12',
    kind: 'builder',
    badge: 'FINALA BOSS · Scrie expresia!',
    prompt: 'Ultima provocare! Construiește reprezentarea parantezată completă:',
    treeExpr: '9(3(1,-),7(-,8))',
    correctExpr: '9(3(1,-),7(-,8))',
    keypadNodes: ['9', '3', '1', '7', '8'],
    explanation: 'Stângul lui 9 este 3(1,-), dreptul este 7(-,8) → 9(3(1,-),7(-,8))!',
  },
];

export function getQuestionSet(count: 8 | 12): Question[] {
  if (count === 12) return ALL_QUESTIONS;
  // Balanced 8-round set: keeps progressive flow + 2 Boss builders!
  return [
    ALL_QUESTIONS[0],
    ALL_QUESTIONS[1],
    ALL_QUESTIONS[2],
    ALL_QUESTIONS[3],
    ALL_QUESTIONS[4],
    ALL_QUESTIONS[5],
    ALL_QUESTIONS[7], // Boss #1
    ALL_QUESTIONS[11], // Boss #2
  ];
}
