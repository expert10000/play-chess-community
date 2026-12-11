// Original flat-vector artwork inspired by traditional Staunton chessmen.
// Shared geometry for both sides, with distinct ivory and ebony finishes.
const shapes={
 p:`<circle cx="32" cy="15.5" r="8.5"/><path d="M25 25 Q32 27 39 25 L37 29 Q36 37 44 45 H20 Q28 37 27 29 Z"/><path class="detail" d="M25 27 H39"/>`,
 r:`<path d="M15 10 H23 V18 H28 V10 H36 V18 H41 V10 H49 V24 L43 28 H21 L15 24 Z"/><path d="M23 28 H41 L39 33 Q39 40 46 45 H18 Q25 40 25 33 Z"/><path class="detail" d="M16 23 H48 M23 29 H41"/>`,
 n:`<path d="M18 45 Q19 35 26 29 L19 32 Q13 32 12 27 L24 15 L25 7 L31 13 Q40 10 47 20 Q55 30 48 45 Z"/><path class="detail" d="M31 13 Q44 18 42 30 Q40 37 36 42 M17 27 L24 24"/><circle class="eye" cx="30" cy="20" r="1.8"/>`,
 b:`<circle cx="32" cy="8" r="3.3"/><path d="M32 12 Q43 20 43 26 Q43 33 37 34 H27 Q21 33 21 26 Q21 20 32 12 Z"/><path d="M25 35 H39 L37 39 L45 45 H19 L27 39 Z"/><path class="detail" d="M37 18 L28 27 M25 35 H39"/>`,
 q:`<path d="M14 18 L24 29 L24 12 L32 26 L40 12 L40 29 L50 18 L45 36 H19 Z"/><circle cx="13.5" cy="15" r="3"/><circle cx="24" cy="9" r="3"/><circle cx="40" cy="9" r="3"/><circle cx="50.5" cy="15" r="3"/><circle cx="32" cy="20" r="2.8"/><path d="M21 37 H43 L40 40 L46 45 H18 L24 40 Z"/><path class="detail" d="M20 33 H44 M22 37 H42"/>`,
 k:`<path d="M29 4 H35 V10 H41 V16 H35 V22 H29 V16 H23 V10 H29 Z"/><path d="M32 21 Q20 13 15 23 Q10 31 23 37 H41 Q54 31 49 23 Q44 13 32 21 Z"/><path d="M24 37 H40 L38 40 L46 45 H18 L26 40 Z"/><path class="detail" d="M32 22 V35 M23 37 H41"/>`
};
const base=`<path d="M19 45 H45 L48 50 H16 Z"/><path d="M16 50 H48 Q53 50 53 56 H11 Q11 50 16 50 Z"/><path class="detail" d="M16 50 H48 M13 56 H51"/>`;
export function stauntonSvg(type,color){
 if(!Object.hasOwn(shapes,type)||!['w','b'].includes(color))return '';
 const white=color==='w',body=white?'#fff5dc':'#29312f',outline=white?'#514a3e':'#101918',detail=white?'#8a806b':'#9ba6a0';
 const drawing=(shapes[type]+base).replaceAll('class="detail"',`fill="none" stroke="${detail}" stroke-width="1.6"`).replaceAll('class="eye"',`fill="${white?outline:detail}" stroke="none"`);
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false" class="staunton-piece" data-piece="${color}${type}"><g fill="${body}" stroke="${outline}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${drawing}</g></svg>`;
}
