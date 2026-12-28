/**
 * The Tamil names of the exhibits and the Tamil question of the decode puzzles that are not yet worded in Tamil line by
 * line (decodeWords.ts words the Tamil puzzle families in full). The exhibit's own lines stay as the engine writes them
 * until each kind gets its full Tamil telling; its heading and the question of what to type read in Tamil already.
 */

/** Exhibit headings, by the engine's English heading. */
export const EXHIBIT_TITLES_TA: Record<string, string> = {
  'The cryptic note': 'புதிரான சீட்டு',
  'The book on the desk (page, line: words)': 'மேசையில் இருந்த புத்தகம் (பக்கம், வரி: சொற்கள்)',
  'Scrawled on a napkin': 'கைக்குட்டைத் தாளில் கிறுக்கியது',
  "Names in the suspect's phone": 'சந்தேக நபரின் போனில் உள்ள பெயர்கள்',
  Keypad: 'எண் பலகை',
  'The scrambled message': 'குழப்பிய செய்தி',
  'Badge number on the desk': 'மேசையில் இருந்த பேட்ஜ் எண்',
  'Note in the margin': 'ஓரத்தில் எழுதிய குறிப்பு',
  'Wall calendar': 'சுவர் நாள்காட்டி',
  'Sticky note on the safe': 'பெட்டகத்தில் ஒட்டிய சீட்டு',
  'Serial numbers in the stack': 'கட்டில் உள்ள வரிசை எண்கள்',
  'Sticky note on the desk': 'மேசையில் ஒட்டிய சீட்டு',
  "Scribbled on the safe's lid": 'பெட்டக மூடியில் கிறுக்கியது',
  'The dial': 'சுழல் பூட்டு',
  'Terminal log: every try so far': 'கணினிப் பதிவு: இதுவரை செய்த முயற்சிகள்',
  'How the terminal answers': 'கணினி எப்படிப் பதில் சொல்கிறது',
  'The keypad under the lamp': 'விளக்கின் கீழ் இருந்த எண் பலகை',
  'What else is known': 'வேறு என்ன தெரியும்',
  'The balance scale log': 'தராசுப் பதிவு',
  "The smuggler's stack": 'கடத்தல்காரனின் கட்டிகள்',
  'The torn receipt': 'கிழிந்த ரசீது',
  'Reading it': 'இதைப் படிப்பது எப்படி',
  'The broken wristwatch and the ticket': 'உடைந்த கைக்கடிகாரமும் சீட்டும்',
  'The cup on the desk': 'மேசையில் இருந்த கோப்பை',
  'Cell tower log': 'செல்பேசிக் கோபுரப் பதிவு',
  'The street grid': 'தெருக் கட்டம்',
  'The casino roll log': 'சூதாட்டக் கூட உருட்டல் பதிவு',
  'Scratched inside the lock plate': 'பூட்டுத் தகட்டின் உள்ளே கீறியது',
  'Scratched along the plate’s edge': 'தகட்டின் ஓரத்தில் கீறியது',
  'How to read it': 'இதைப் படிப்பது எப்படி',
  'Two copies of the same ledger': 'ஒரே கணக்கேட்டின் இரண்டு படிகள்',
  "The auditor's note": 'தணிக்கையாளரின் குறிப்பு',
  'What they say': 'அவர்கள் சொல்வது',
  'What the scales say': 'தராசுகள் காட்டுவது',
  "The witness's account": 'சாட்சியின் கூற்று',
  'The ledger': 'கணக்கேடு',
  'The safe': 'பெட்டகம்',
  'About the owner': 'உரிமையாளரைப் பற்றி',
  'His PINs, week by week': 'வாரம் வாரமாக அவனுடைய ரகசிய எண்கள்',
  'The profile': 'ஆளைப் பற்றிய குறிப்பு',
  'The branch books, counted by leading digit': 'கிளைக் கணக்குகள், முதல் இலக்கப்படி எண்ணியது',
  'What each man faces': 'ஒவ்வொருவருக்கும் காத்திருப்பது',
  'The gate book and the ferry board': 'வாயில் பதிவேடும் படகு அட்டவணையும்',
  'The slips, in the order they were paid': 'சீட்டுகள், பணம் கொடுத்த வரிசையில்',
  'The ledger clerk says': 'கணக்கு எழுத்தர் சொல்வது',
  "The owner's reminder card": 'உரிமையாளரின் நினைவூட்டு அட்டை',
  'The lock': 'பூட்டு',
  'What each of them told you': 'ஒவ்வொருவரும் உங்களிடம் சொன்னது',
  'What you know about them': 'அவர்களைப் பற்றி உங்களுக்குத் தெரிந்தது',
  'The crew, timed on the gangway': 'நடைப்பாலத்தில் குழுவினரின் நேரம்',
  'The gangway at night': 'இரவில் நடைப்பாலம்',
  'The rig, drawn from what was left of it': 'எரிந்து மிஞ்சியதிலிருந்து வரைந்த அமைப்பு',
  'Note from the fire officer': 'தீயணைப்பு அதிகாரியின் குறிப்பு',
  'The crate floor (rows A, B, ...; columns 1, 2, ...)': 'பெட்டிகள் அடுக்கிய தளம் (வரிசைகள் A, B, ...; நெடுவரிசைகள் 1, 2, ...)',
  'How the tags work': 'அட்டைகள் எப்படி வேலை செய்கின்றன',
};

/** Places and people a question names, as Tamil writes them; a name not here stays as written. */
export const NAMES_TA: Record<string, string> = {
  Lisbon: 'லிஸ்பன்', Nairobi: 'நைரோபி', Tokyo: 'டோக்கியோ', Perth: 'பெர்த்', Auckland: 'ஆக்லாந்து', Halifax: 'ஹாலிஃபாக்ஸ்', Singapore: 'சிங்கப்பூர்',
  Denver: 'டென்வர்', Dubai: 'துபாய்', Reykjavik: 'ரெய்க்யாவிக்', Cairo: 'கெய்ரோ', Lima: 'லிமா', 'Port Calder': 'போர்ட் கால்டர்', Mumbai: 'மும்பை', "the broker's port": 'தரகரின் துறைமுகம்',
  Crane: 'கிரேன்', Vex: 'வெக்ஸ்', Kane: 'கேன்', Devaraj: 'தேவராஜ்', Meena: 'மீனா', Tip: 'டிப்',
};
export const nameTa = (n: string) => NAMES_TA[n] ?? n;

/** The question of what to type, by pattern; a question that no pattern fits stays as the engine words it. */
const QUESTIONS_TA: [RegExp, (...m: string[]) => string][] = [
  [/^Each triple is page-line-word\./, () => 'ஒவ்வொரு மூன்றும் பக்கம்-வரி-சொல். ஒவ்வொரு சொல்லையும் கண்டுபிடித்து, இடைவெளி விட்டு வரிசையாகத் தட்டச்சு செய்யுங்கள்.'],
  [/^Each digit is a key on an old phone\./, () => 'ஒவ்வொரு இலக்கமும் பழைய போனின் ஒரு விசை. பட்டியலில் கைக்குட்டைத் தாளில் எழுதிய பெயர் எது? அதைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Undo the shifts and type the hidden word\.$/, () => 'நகர்த்தியதைத் திருப்பி, மறைந்த சொல்லைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Work out the new date and type the four-digit PIN\.$/, () => 'புதிய தேதியைக் கண்டுபிடித்து, நான்கு இலக்க ரகசிய எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^One serial breaks the rule: it was forged\. Type it\.$/, () => 'ஒரு வரிசை எண் விதியை மீறுகிறது: அது போலி. அதைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Work out where it stops each time and type the code\.$/, () => 'ஒவ்வொரு முறையும் எங்கே நிற்கிறது என்று கண்டுபிடித்து, குறியீட்டைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Work out the code and type it\.$/, () => 'குறியீட்டைக் கண்டுபிடித்துத் தட்டச்சு செய்யுங்கள்.'],
  [/^Work out the PIN and type it\.$/, () => 'ரகசிய எண்ணைக் கண்டுபிடித்துத் தட்டச்சு செய்யுங்கள்.'],
  [/^Which bar is the fake\? Type its number\.$/, () => 'எந்தக் கட்டி போலி? அதன் எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Which bar is the fake, and is it lighter or heavier\?/, () => 'எந்தக் கட்டி போலி, அது எடை குறைவா கூடுதலா? எண்ணைத் தட்டச்சு செய்து, பிறகு LIGHTER (குறைவு) அல்லது HEAVIER (கூடுதல்) என்று தட்டச்சு செய்யுங்கள்.'],
  [/^What was the price of the item that was torn off\?/, () => 'கிழிந்து போன பொருளின் விலை என்ன? டாலர் தொகையைத் தட்டச்சு செய்யுங்கள்.'],
  [/^What was the real local time in (.+) when the watch stopped\?/, (_, city) => `கடிகாரம் நின்றபோது ${nameTa(city)} நகரின் உண்மையான உள்ளூர் நேரம் என்ன? 24 மணி நேரக் கணக்கில் நான்கு இலக்கங்களைத் தட்டச்சு செய்யுங்கள் (எ.கா. 0415).`],
  [/^At what time was it poured\?/, () => 'அது எப்போது ஊற்றப்பட்டது? 24 மணி நேரக் கணக்கில் நான்கு இலக்கங்களைத் தட்டச்சு செய்யுங்கள் (எ.கா. 2245).'],
  [/^Where is the hideout\?/, () => 'மறைவிடம் எங்கே? சந்திப்பை x பிறகு y என, இடைவெளி விட்டுத் தட்டச்சு செய்யுங்கள் (எ.கா. 4 17).'],
  [/^Which die is rigged\? Type its number\.$/, () => 'எந்தப் பகடை மோசடியானது? அதன் எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Shade the studs so every row and column fits\./, () => 'ஒவ்வொரு வரிசையும் நெடுவரிசையும் பொருந்தும்படி புள்ளிகளை நிழலிடுங்கள். நீங்கள் முடித்த கட்டமே குறியீடு.'],
  [/^What is the true amount on the altered line\?/, () => 'மாற்றிய வரியின் உண்மையான தொகை என்ன? டாலர் தொகையைத் தட்டச்சு செய்யுங்கள்.'],
  [/^How many crates were really loaded\?/, () => 'உண்மையில் எத்தனை பெட்டிகள் ஏற்றப்பட்டன? எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^What was the true time of the break-in\?/, () => 'உடைப்பு நடந்த உண்மையான நேரம் என்ன? 24 மணி நேரக் கணக்கில் நான்கு இலக்கங்களைத் தட்டச்சு செய்யுங்கள் (எ.கா. 2245).'],
  [/^What amount did (.+) really write on the forged line\?/, (_, who) => `போலி வரியில் ${nameTa(who)} உண்மையில் எழுதிய தொகை என்ன? டாலர் தொகையைத் தட்டச்சு செய்யுங்கள்.`],
  [/^What is the safe's code\? Type four digits\.$/, () => 'பெட்டகத்தின் குறியீடு என்ன? நான்கு இலக்கங்களைத் தட்டச்சு செய்யுங்கள்.'],
  [/^What PIN will he set in week (\d+)\?/, (_, w) => `${w}-ஆம் வாரத்தில் அவன் வைக்கும் ரகசிய எண் என்ன? நான்கு இலக்கங்களைத் தட்டச்சு செய்யுங்கள்.`],
  [/^How many entries are in the invented book\?/, () => 'புனைந்த கணக்கில் எத்தனை பதிவுகள் உள்ளன? எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^How many years do the two serve together\?/, () => 'இருவரும் சேர்ந்து எத்தனை ஆண்டுகள் சிறையில் இருப்பார்கள்? எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^How many people were there when the speech began\?/, () => 'பேச்சு தொடங்கியபோது எத்தனை பேர் இருந்தார்கள்? எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^How many people walked out\?/, () => 'எத்தனை பேர் வெளியேறினார்கள்? எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Which ferry did he catch\?/, () => 'அவன் எந்தப் படகைப் பிடித்தான்? அது புறப்படும் நேரத்தை நான்கு இலக்கங்களாகத் தட்டச்சு செய்யுங்கள்.'],
  [/^What amount is on the next slip\?/, () => 'அடுத்த சீட்டில் உள்ள தொகை என்ன? எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Only one (\d+)-digit code keeps every rule on the card\./, (_, n) => `அட்டையில் உள்ள எல்லா விதிகளையும் காக்கும் ${n} இலக்கக் குறியீடு ஒன்றே ஒன்றுதான். அதைத் தட்டச்சு செய்யுங்கள்.`],
  [/^Who did it\? Type their name\.$/, () => 'இதைச் செய்தது யார்? அவருடைய பெயரைத் தட்டச்சு செய்யுங்கள்.'],
  [/^What is the fewest minutes the whole crew needed to get across\?/, () => 'குழு முழுவதும் கடக்கக் குறைந்தது எத்தனை நிமிடங்கள் ஆனது? எண்ணைத் தட்டச்சு செய்யுங்கள்.'],
  [/^At what time did the fire start\?/, () => 'தீ எப்போது தொடங்கியது? 24 மணி நேரக் கணக்கில் நான்கு இலக்கங்களைத் தட்டச்சு செய்யுங்கள்.'],
  [/^Which crates hold the goods\?/, () => 'எந்தப் பெட்டிகளில் சரக்கு உள்ளது? வரிசை வரிசையாகப் படிக்கும் வரிசையில், இடைவெளி விட்டுத் தட்டச்சு செய்யுங்கள் (எ.கா. A2 C4).'],
];

/** A decode question in Tamil, or the English one when no Tamil wording fits it. */
export function questionTa(q: string): string {
  for (const [re, say] of QUESTIONS_TA) {
    const m = q.match(re);
    if (m) return say(...m);
  }
  return q;
}
