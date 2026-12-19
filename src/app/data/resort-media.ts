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
};

/** Fotografia de fundal pentru pagina de autentificare și antetul recomandărilor (Valea Soarelui, Bucegi). */
export const HERO_MEDIA = media(
  '4/4d/Ski_on_%22Sun_Valley%22_-_Bucegi_Mountain_-_panoramio.jpg',
  'florin_glontaru',
  'CC BY 3.0',
  'Prahova',
);
