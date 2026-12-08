// Spot checks for web/categorize.js, mostly drum-kit shorthand that used to fall into Other Drums.
//   node tools/test_categorize.mjs
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../web/categorize.js');
const cases = [
  ['Rock Kits/Rock Kit Samples/SRK_RM_HHO_01.WAV', 'Hi-Hats Open'],
  ['Rock Kits/Rock Kit Add-On Samples/SRK_RM_CNA_03.WAV', 'Cymbals'],
  ['Heavy Rock Kits/Samples/HRK_PZM_chna_02.WAV', 'Cymbals'],
  ['Rock Kits/Samples/SRK_RM_SPLSH_02.WAV', 'Cymbals'],
  ['Rock Kits/Samples/SRK_RM_STK_15.WAV', 'Rims & Sticks'],
  ['Heavy Rock Kits/Samples/HRK_PZM_rdeBel_06.WAV', 'Cymbals'],
  ['Rock Kits/Samples/SRK_RM_CRSH_04.WAV', 'Cymbals'],
  ['Rock Kits/Samples/SRK_PZM_HHR_14.WAV', 'Hi-Hats'],
  ['Rock Kits/Samples/SRK_RM_RGH_15.WAV', 'Snares'],
  ['Rock Kits/Samples/SRK_RM_CSH_08.WAV', 'Cymbals'],
  ['Rock Kits/Samples/SRK_RM_WDB_09.WAV', 'Percussion'],
  ['Battery Kits/Argon samples/tiny hht op.wav', 'Hi-Hats Open'],
  ['Battery Kits/Alais samples/HHCL1-07.wav', 'Hi-Hats Closed'],
  ['Acoustic Kit - multi mic/Samples/RIDEdPZM.wav', 'Cymbals'],
  ['Acoustic Kit - multi mic/Samples/OPHHfDIR.wav', 'Hi-Hats Open'],
  ['Acoustic Kit - multi mic/Samples/SDqOH.wav', 'Snares'],
  ['Acoustic Kit - multi stick/Multi Stick Kit Samples/f07_ac2ftmhnd_05.wav', 'Toms'],
  ['Acoustic Kit - multi stick/Multi Stick Kit Samples/c04_ac2hhcsml_14.wav', 'Hi-Hats Closed'],
  ['Acoustic Kit - multi stick/Multi Stick Kit Samples/a01_ac2bsdrm1_13.wav', 'Kicks'],
  ['Alesis DM-PRO/AcSn/AcSn_Region_018.wav', 'Snares'],
  ['Alesis DM-PRO/EBD/EBD_Region_075.wav', 'Kicks'],
  ['GM Kit/GM Kit Samples/gmsnr_l22.wav', 'Snares'],
  ['GM Kit/GM Kit Samples/gmsnr_rsht_l22.wav', 'Rims & Sticks'],
  ['Kore 2/Drum Kit Samples/f3_cng_bt_l15.wav', 'Percussion'],
  ['Kore 2/Drum Kit Samples/gmtria_opn_11.wav', 'Percussion'],
  ['Battery 2 Kits/3 - Electronic Kits/Dusty Circuit Samples/Dusty_HiBottom_V3_M.wav', 'Other Drums'],
  ['Battery 2 Kits/2 - Percussion Kits/Orchestral Percussion Kit/Orchestral Samples (16bit)/tam_03.wav', 'Percussion'],
  ['simple waveform kit Samples/tri512.wav', 'Synths & Leads'],
  ['West African Kit (Drums)/World Percussion/ACD_STK_OPN_01.WAV', 'Percussion'],
];
let bad = 0;
for (const [f, want] of cases) { const got = C.categorize(f); if (got !== want) { bad++; console.log(`✗ ${f}\n    want ${want}, got ${got}`); } }
console.log(bad ? `${bad} of ${cases.length} failed` : `all ${cases.length} passed`);
process.exit(bad ? 1 : 0);
