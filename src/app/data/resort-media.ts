/**
 * Fotografiile stațiunilor pilot, de pe Wikimedia Commons (licențe libere, cu atribuire).
 * Se încarcă direct de pe upload.wikimedia.org, la lățimile standard (960 / 1280 px).
 */
export interface ResortMedia {
  photo: string;
  photoLarge: string;
  credit: string;
  license: string;
  source: string;
  county: string;
  /** Două-trei propoziții despre stațiune, afișate în popup-ul de pe hartă. */
  description: string;
}

const thumb = (path: string, w: number) => {
  const file = path.split('/').pop()!;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/${w}px-${file}`;
};

const media = (path: string, credit: string, license: string, county: string, description = ''): ResortMedia => ({
  description,
  photo: thumb(path, 960),
  photoLarge: thumb(path, 1280),
  credit,
  license,
  county,
  source: `https://commons.wikimedia.org/wiki/File:${path.split('/').pop()}`,
});

/** Pârtie generică (pentru stațiunile fără fotografie proprie pe Wikimedia Commons). */
const GENERIC = '7/75/Looking_down_Black_Bear_%283075769292%29.jpg';

export const RESORT_MEDIA: Record<string, ResortMedia> = {
  'poiana-brasov': media('e/e5/Poiana_brasov.jpg', 'Surovyi', 'CC BY 2.5', 'Brașov',
    'Cea mai mare stațiune de schi din țară, pe versanții Postăvarului, la câțiva kilometri de Brașov. Are pârtii pentru toate nivelurile, de la zonele de școală la pârtiile negre de sus.'),
  sinaia: media('5/53/Ski_resort_3_sinaia_romania.jpg', 'John Salatas', 'CC BY-SA 4.0', 'Prahova',
    'Pârtiile urcă în Munții Bucegi, între Cota 1400 și Cota 2000, cu acces pe cablu din oraș. Zona de sus, mai înaltă și mai expusă, e potrivită pentru schiori de nivel mediu și avansat.'),
  predeal: media('f/f1/PARTIE_PREDEAL_ASD_-_panoramio.jpg', 'Sebastian Dumitrescu', 'CC BY-SA 3.0', 'Brașov',
    'Cel mai înalt oraș din țară, cu pârtiile de pe Clăbucet aproape de centru. Pârtii scurte și prietenoase, bune pentru începători și familii; unele au nocturnă.'),
  azuga: media('7/7f/Azuga_panorama.jpg', 'young shanahan', 'CC BY 2.0', 'Prahova',
    'Pe Valea Prahovei, cu pârtiile din zona Sorica, în Munții Baiului. Pârtii lungi și late, potrivite pentru schiorii de nivel mediu.'),
  straja: media('1/15/Straja%2C_Lupeni%2C_Romania_%28Unsplash%29.jpg', 'Vlad Fara', 'CC0', 'Hunedoara',
    'Deasupra orașului Lupeni, în Munții Vâlcan. Multe pârtii scurte și medii, cu nocturnă, într-o zonă cu pădure de brad.'),
  // stațiunile adăugate în decembrie (fără poză pe Commons: fotografie generică de pârtie)
  'muntele-mic': media(GENERIC, 'Rudi Riet', 'CC BY-SA 2.0', 'Caraș-Severin',
    'Stațiune în Munții Țarcu, în Caraș-Severin, cu pârtii pe versanții de deasupra Văii Bistrei.'),
  parang: media(GENERIC, 'Rudi Riet', 'CC BY-SA 2.0', 'Hunedoara',
    'Pârtiile de deasupra Petroșaniului, în Munții Parâng, cu acces pe cablu din zona orașului.'),
  semenic: media('9/98/Semenic_Ski_Resort_in_Romania_-_February_2011.jpg', 'Eugen D.', 'CC BY-SA 3.0', 'Caraș-Severin',
    'Pe platoul Semenicului, în Munții Banatului, aproape de Reșița. Pârtii scurte și line, bune pentru începători.'),
  sureanu: media(GENERIC, 'Rudi Riet', 'CC BY-SA 2.0', 'Alba',
    'Transalpina Ski Resort, în Munții Șureanu, lângă lacul Oașa, pe drumul Transalpina.'),
  paltinis: media('9/90/P%C4%83ltini%C5%9F_iarna26.JPG', 'Gelu Stanescu', 'CC BY-SA 3.0', 'Sibiu',
    'Stațiunea de lângă Sibiu, cu pârtiile Arena Platoș, între păduri de molid, potrivite pentru începători și nivel mediu.'),
  vidra: media('3/3b/Vidra_-_panoramio_%281%29.jpg', 'IonutDragu', 'CC BY-SA 3.0', 'Vâlcea',
    'Ski Vidra, lângă lacul Vidra din Munții Lotrului, aproape de drumul Transalpina.'),
  borsa: media(GENERIC, 'Rudi Riet', 'CC BY-SA 2.0', 'Maramureș',
    'Pârtiile din stațiunea Borșa, în nordul Maramureșului.'),
  ranca: media('f/fa/Sta%C8%9Biunea_R%C3%A2nca%2C_2011.jpg', 'Emilian Robert Vicol', 'CC BY 2.0', 'Gorj',
    'Pe Transalpina, în Munții Parâng, județul Gorj. Pârtii late, bune pentru începători și nivel mediu.'),
};

/** Fotografia de fundal pentru pagina de autentificare și antetul recomandărilor (Valea Soarelui, Bucegi). */
export const HERO_MEDIA = media(
  '4/4d/Ski_on_%22Sun_Valley%22_-_Bucegi_Mountain_-_panoramio.jpg',
  'florin_glontaru',
  'CC BY 3.0',
  'Prahova',
);
