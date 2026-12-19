/**
 * Fotografii reprezentative pentru popup-urile de pe hartă (tip de raport, tip de zăpadă,
 * dificultatea pârtiei, tipul instalației). Wikimedia Commons, licențe libere – creditele sunt în README.
 */
export interface CategoryPhoto {
  url: string;
  credit: string;
  license: string;
}

const photo = (path: string, credit: string, license: string): CategoryPhoto => ({
  url: `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/500px-${path.split('/').pop()}`,
  credit,
  license,
});

export const CATEGORY_PHOTOS = {
  coada: photo("2/2c/WAITING_TO_BOARD_THE_GONDOLA_FOR_THE_RIDE_UP_LIONSHEAD_MOUNTAIN_-_NARA_-_554243.jpg", "Ron Hoffman (NARA)", "Domeniu public"),
  aglomeratie: photo("7/7d/Perfect_North_Slopes-_III_%283245557441%29.jpg", "Serge Melki", "CC BY 2.0"),
  pudra: photo("2/2d/Skiing_powder_snow_Chamonix.JPG", "Webwizzard", "CC BY-SA 4.0"),
  batuta: photo("a/a6/Corduroy_piste_created_by_piste_basher-snow_groomer.jpg", "Iainmski", "CC BY-SA 4.0"),
  zapada: photo("7/75/Looking_down_Black_Bear_%283075769292%29.jpg", "Rudi Riet", "CC BY-SA 2.0"),
  pericol: photo("7/70/Avalanche_danger_sign_%28Unsplash%29.jpg", "Nicolas Cool", "CC0"),
  novice: photo("c/c5/Ski_school_children_skiing_in_front_of_bar_Le_Village_Igloo%2C_La_Rosi%C3%A8re%2C_2024.jpg", "DimiTalen", "CC0"),
  easy: photo("9/93/Schwarzenberg-Boedele-Skiing_sign_blue_Route_3-01ASD.jpg", "Asurnipal", "CC BY-SA 4.0"),
  intermediate: photo("7/7d/Piste_Rouge_sous_la_Cime_de_Caron_%C3%A0_Val_Thorens_%28f%C3%A9vrier_2024%29.JPG", "Florian Pépellin", "CC BY-SA 4.0"),
  advanced: photo("6/68/Mt_Baker_Ski_Area_Chair_5_and_Gabl%27s_run.jpg", "SherpardH1239a", "CC0"),
  freeride: photo("3/38/Telemark_skiing_-_Pyrenees.jpg", "timuzapata", "CC BY-SA 2.0 FR"),
  gondola: photo("a/a8/Voss_Gondol_Aerial_gondola_passenger_lift_%28taubane%29_Summit_station_top_terminal_at_the_Hanguren_Hangurstoppen_mountain_820_m_Cableway_Cabin_Ski_resort_Snow_etc_Voss_Norway_2019-11-20_DSC00709.jpg", "Wolfmann", "CC BY-SA 4.0"),
  chair: photo("7/72/Ski_resort%2C_Soelden_%28P1032646%29.jpg", "Matti Blume", "CC BY-SA 4.0"),
  drag: photo("9/91/Sch%C3%B6ngrabenlift_26402.JPG", "Michael Wolf", "CC BY-SA 3.0"),
} as const;

type Key = keyof typeof CATEGORY_PHOTOS;

/** Fotografia pentru un raport: după tipul zăpezii pentru rapoartele de zăpadă, altfel după tipul raportului. */
export function reportPhoto(type: string, snowType?: string | null): CategoryPhoto {
  if (type === 'zapada') {
    if (snowType === 'pudra') return CATEGORY_PHOTOS.pudra;
    if (snowType === 'batuta') return CATEGORY_PHOTOS.batuta;
    return CATEGORY_PHOTOS.zapada;
  }
  return CATEGORY_PHOTOS[(type as Key)] ?? CATEGORY_PHOTOS.aglomeratie;
}

/** Fotografia pentru o pârtie, după dificultate (scara OSM). */
export function runPhoto(difficulty: string): CategoryPhoto {
  if (difficulty === 'expert') return CATEGORY_PHOTOS.advanced;
  return CATEGORY_PHOTOS[(difficulty as Key)] ?? CATEGORY_PHOTOS.zapada;
}

/** Fotografia pentru o instalație pe cablu, după tip. */
export function liftPhoto(liftType: string): CategoryPhoto {
  if (['gondola', 'cable_car', 'mixed_lift'].includes(liftType)) return CATEGORY_PHOTOS.gondola;
  if (liftType === 'chair_lift') return CATEGORY_PHOTOS.chair;
  return CATEGORY_PHOTOS.drag;
}
