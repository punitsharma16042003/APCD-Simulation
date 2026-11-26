import { DeviceDefinition, DeviceId, ParameterValues } from '../types/apcd';
import {
  CYCLONE_COMPONENTS,
  CYCLONE_EQUATIONS,
  CYCLONE_PARAMETERS,
  CYCLONE_PRESETS,
  CYCLONE_TEST_CASES,
} from './cyclone/cycloneParameters';
import { simulateCyclone } from './cyclone/cycloneEngine';
import {
  BAGHOUSE_COMPONENTS,
  BAGHOUSE_EQUATIONS,
  BAGHOUSE_PARAMETERS,
  BAGHOUSE_PRESETS,
  BAGHOUSE_TEST_CASES,
} from './baghouse/baghouseParameters';
import { simulateBaghouse } from './baghouse/baghouseEngine';
import {
  ESP_COMPONENTS,
  ESP_EQUATIONS,
  ESP_PARAMETERS,
  ESP_PRESETS,
  ESP_TEST_CASES,
} from './esp/espParameters';
import { simulateEsp } from './esp/espEngine';
import {
  VENTURI_COMPONENTS,
  VENTURI_EQUATIONS,
  VENTURI_PARAMETERS,
  VENTURI_PRESETS,
  VENTURI_TEST_CASES,
} from './venturi/venturiParameters';
import { simulateVenturi } from './venturi/venturiEngine';
import {
  SETTLING_COMPONENTS,
  SETTLING_EQUATIONS,
  SETTLING_PARAMETERS,
  SETTLING_PRESETS,
  SETTLING_TEST_CASES,
} from './settling/settlingParameters';
import { simulateSettling } from './settling/settlingEngine';
import {
  PACKED_BED_COMPONENTS,
  PACKED_BED_EQUATIONS,
  PACKED_BED_PARAMETERS,
  PACKED_BED_PRESETS,
  PACKED_BED_TEST_CASES,
} from './packedBed/packedBedParameters';
import { simulatePackedBed } from './packedBed/packedBedEngine';
import {
  CARBON_COMPONENTS,
  CARBON_EQUATIONS,
  CARBON_PARAMETERS,
  CARBON_PRESETS,
  CARBON_TEST_CASES,
} from './carbonAdsorber/carbonAdsorberParameters';
import { simulateCarbonAdsorber } from './carbonAdsorber/carbonAdsorberEngine';
import {
  FGD_COMPONENTS,
  FGD_EQUATIONS,
  FGD_PARAMETERS,
  FGD_PRESETS,
  FGD_TEST_CASES,
} from './fgd/fgdParameters';
import { simulateFgd } from './fgd/fgdEngine';
import {
  SCR_COMPONENTS,
  SCR_EQUATIONS,
  SCR_PARAMETERS,
  SCR_PRESETS,
  SCR_TEST_CASES,
} from './scr/scrParameters';
import { simulateScr } from './scr/scrEngine';
import {
  THERMAL_OXIDIZER_COMPONENTS,
  THERMAL_OXIDIZER_EQUATIONS,
  THERMAL_OXIDIZER_PARAMETERS,
  THERMAL_OXIDIZER_PRESETS,
  THERMAL_OXIDIZER_TEST_CASES,
} from './thermalOxidizer/thermalOxidizerParameters';
import { simulateThermalOxidizer } from './thermalOxidizer/thermalOxidizerEngine';

export const DEVICE_REGISTRY: Record<DeviceId, DeviceDefinition> = {
  cyclone: {
    id: 'cyclone',
    name: 'Cyclone Separator',
    shortName: 'Cyclone',
    category: 'particulate',
    pollutantTarget: 'Coarse & Medium PM (> 5 µm)',
    tagline: 'Centrifugal inertial vortex separator',
    description:
      'Uses a tangential inlet to create a high-speed outer helical vortex that drives dust particles radially to the wall and into a bottom hopper while cleaned gas exits upward through the vortex finder.',
    operatingPrinciples:
      'Lapple / Shepherd-Lapple centrifugal separation with log-normal particle size distribution integration.',
    components: CYCLONE_COMPONENTS,
    parameters: CYCLONE_PARAMETERS,
    presets: CYCLONE_PRESETS,
    equations: CYCLONE_EQUATIONS,
    assumptions: [
      'Steady-state incompressible gas flow evaluated at operating temperature.',
      'Uniform tangential inlet velocity profile (v_i = Q / (a·b)).',
      'Standard tangential entry without inlet vane (K = 16 in Shepherd-Lapple ΔP).',
      'No particle agglomeration or electrostatic wall adhesion effects.',
    ],
    validityNotes: [
      'Most accurate for particle sizes ≥ 5 µm and inlet velocities 12–28 m/s.',
      'Extreme dust loadings (> 50 g/Nm³) can dampen vortex swirl and reduce ΔP.',
    ],
    references: [
      'Lapple, C. E. (1951). Processes use many collector types. Chem. Eng., 58(5), 144–151.',
      'Shepherd, C. B., & Lapple, C. E. (1939). Flow pattern and pressure drop in cyclone dust collectors. Ind. Eng. Chem.',
      'Cooper, C. D., & Alley, F. C. (2011). Air Pollution Control: A Design Approach (4th ed.).',
    ],
    testCases: CYCLONE_TEST_CASES,
    simulate: simulateCyclone,
  },
  baghouse: {
    id: 'baghouse',
    name: 'Baghouse Fabric Filter',
    shortName: 'Baghouse',
    category: 'particulate',
    pollutantTarget: 'Fine & Sub-Micron PM (> 99%)',
    tagline: 'Pulse-jet porous fabric & dust-cake collector',
    description:
      'Passes dust-laden gas through an array of cylindrical woven or felted fabric bags. A porous dust cake forms on the bag exterior, delivering ultra-high efficiency down to sub-micron PM, periodically dislodged by compressed air pulse jets.',
    operatingPrinciples:
      'Darcy-Forchheimer porous cake filtration combined with cyclic pulse-jet cleaning dynamics.',
    components: BAGHOUSE_COMPONENTS,
    parameters: BAGHOUSE_PARAMETERS,
    presets: BAGHOUSE_PRESETS,
    equations: BAGHOUSE_EQUATIONS,
    assumptions: [
      'Uniform gas distribution across all active filter bags in the compartment.',
      'Time-averaged dust cake loading over the cleaning cycle.',
      'Constant fabric pore structure without moisture blinding or dew-point condensation.',
    ],
    validityNotes: [
      'Maintain Air-to-Cloth ratio between 0.8 and 1.8 m/min for pulse-jet collectors.',
      'Gas temperature must always stay safely below fabric continuous rating.',
    ],
    references: [
      'US EPA Air Pollution Control Cost Manual — Section 6: Particulate Matter Controls (Baghouses).',
      'Turner, J. H., et al. (1998). Baghouse Design and Operation.',
    ],
    testCases: BAGHOUSE_TEST_CASES,
    simulate: simulateBaghouse,
  },
  esp: {
    id: 'esp',
    name: 'Electrostatic Precipitator (ESP)',
    shortName: 'ESP',
    category: 'particulate',
    pollutantTarget: 'Fine Fly Ash & Sub-Micron PM',
    tagline: 'High-voltage corona charging & plate precipitation',
    description:
      'Ionizes gas via high-voltage negative corona discharge electrodes suspended between grounded parallel collection plates. Charged particles migrate laterally toward the plates with minimal gas-side pressure drop.',
    operatingPrinciples:
      'Deutsch-Anderson exponential precipitation law (and Matts-Öhnfeldt modified exponent) coupled with electric field scaling.',
    components: ESP_COMPONENTS,
    parameters: ESP_PARAMETERS,
    presets: ESP_PRESETS,
    equations: ESP_EQUATIONS,
    assumptions: [
      'Idealized turbulent mixing normal to collection plates (Deutsch-Anderson).',
      'No severe back-corona from ultra-high resistivity ash (> 10¹² Ω·cm).',
      'Negligible sneakage bypass through top/bottom baffles.',
    ],
    validityNotes: [
      'Maintain E-field between 1.8 kV/cm (corona onset) and 4.8 kV/cm (sparkover limit).',
      'Keep gas lane velocity below 1.8 m/s to minimize rapping re-entrainment.',
    ],
    references: [
      'White, H. J. (1963). Industrial Electrostatic Precipitation. Addison-Wesley.',
      'Parker, K. R. (1997). Applied Electrostatic Precipitation. Blackie Academic.',
    ],
    testCases: ESP_TEST_CASES,
    simulate: simulateEsp,
  },
  venturi: {
    id: 'venturi',
    name: 'Venturi Wet Scrubber',
    shortName: 'Venturi',
    category: 'particulate',
    pollutantTarget: 'Fine PM, Sticky Dust & Acid Mists',
    tagline: 'High-shear throat atomization & inertial droplet capture',
    description:
      'Accelerates exhaust gas through a constricted throat (40–100 m/s) where injected water sheets shear into dense fine droplets. Particles impact droplets violently, then a cyclonic mist eliminator separates the contaminated slurry.',
    operatingPrinciples:
      'Calvert contacting-power pressure drop correlation paired with inertial impaction cut-size modeling.',
    components: VENTURI_COMPONENTS,
    parameters: VENTURI_PARAMETERS,
    presets: VENTURI_PRESETS,
    equations: VENTURI_EQUATIONS,
    assumptions: [
      'Complete droplet acceleration in throat (Calvert momentum balance).',
      'Adiabatic gas saturation occurs rapidly in converging/throat zone.',
      'Cyclonic demister separates > 99.5% of scrubbed droplets downstream.',
    ],
    validityNotes: [
      'Throat velocity below 35 m/s yields poor atomization; > 120 m/s causes severe erosion and excessive fan power.',
    ],
    references: [
      'Calvert, S. (1970). Venturi and other atomizing scrubbers efficiency and pressure drop. AIChE J.',
      'Semrau, K. T. (1977). Practical process design of particulate scrubbers. Chem. Eng.',
    ],
    testCases: VENTURI_TEST_CASES,
    simulate: simulateVenturi,
  },
  settling: {
    id: 'settling',
    name: 'Gravity Settling Chamber',
    shortName: 'Settling',
    category: 'particulate',
    pollutantTarget: 'Coarse Dust (> 40 µm)',
    tagline: 'Low-ΔP gravitational deceleration & baffle trays',
    description:
      'Expands gas velocity inside a wide chamber (often divided by horizontal Howard trays) so coarse particles fall out under gravity before hitting a downstream fine collector.',
    operatingPrinciples:
      'Stokes terminal settling velocity balanced against residence time and horizontal re-entrainment limits.',
    components: SETTLING_COMPONENTS,
    parameters: SETTLING_PARAMETERS,
    presets: SETTLING_PRESETS,
    equations: SETTLING_EQUATIONS,
    assumptions: [
      'Uniform plug-to-turbulent horizontal velocity across chamber height.',
      'Stokes drag regime (valid for Re_p < 1; transitional coarse dust slightly conservative).',
    ],
    validityNotes: [
      'Keep horizontal gas velocity below 3.0 m/s to prevent settled dust pickup.',
      'Only practical as a pre-cleaner for particles larger than ~35–40 µm.',
    ],
    references: [
      'Cooper, C. D., & Alley, F. C. (2011). Air Pollution Control: A Design Approach.',
    ],
    testCases: SETTLING_TEST_CASES,
    simulate: simulateSettling,
  },
  packed_bed: {
    id: 'packed_bed',
    name: 'Packed-Bed Absorption Tower',
    shortName: 'Packed Bed',
    category: 'gaseous',
    pollutantTarget: 'Soluble Acid/Alkaline Gases (HCl, NH₃, HF)',
    tagline: 'Counter-current mass transfer packing column',
    description:
      'Flows contaminated gas upward through high-surface-area packing irrigated counter-currently by a liquid solvent, transferring soluble gases into the liquid phase before passing a top mist eliminator.',
    operatingPrinciples:
      'HTU–NTU gas-film mass transfer integrated with irrigated packing flooding and pressure drop.',
    components: PACKED_BED_COMPONENTS,
    parameters: PACKED_BED_PARAMETERS,
    presets: PACKED_BED_PRESETS,
    equations: PACKED_BED_EQUATIONS,
    assumptions: [
      'Dilute soluble gas absorption with excess chemical reagent in scrubbing liquid (negligible equilibrium back-pressure).',
      'Uniform liquid distribution across tower cross-section.',
    ],
    validityNotes: [
      'Design superficial velocity below 70–75% of hydraulic flooding limit.',
    ],
    references: [
      'Treybal, R. E. (1980). Mass-Transfer Operations (3rd ed.). McGraw-Hill.',
      'Eckert, J. S. (1970). Selecting the proper distillation column packing.',
    ],
    testCases: PACKED_BED_TEST_CASES,
    simulate: simulatePackedBed,
  },
  carbon_adsorber: {
    id: 'carbon_adsorber',
    name: 'Activated Carbon Adsorber',
    shortName: 'Carbon Bed',
    category: 'gaseous',
    pollutantTarget: 'VOCs, Solvents & Odors',
    tagline: 'Microporous fixed-bed VOC adsorption & breakthrough',
    description:
      'Passes cool VOC-laden air through a deep bed of microporous granular activated carbon (GAC) where organic molecules physisorb onto internal pore walls until bed saturation (breakthrough).',
    operatingPrinciples:
      'Wheeler-Jonas breakthrough kinetics coupled with Ergun packed-bed pressure drop.',
    components: CARBON_COMPONENTS,
    parameters: CARBON_PARAMETERS,
    presets: CARBON_PRESETS,
    equations: CARBON_EQUATIONS,
    assumptions: [
      'Isothermal fixed-bed operation below 50% relative humidity.',
      'Uniform granular pellet size (4 mm) and 480 kg/m³ bulk density.',
    ],
    validityNotes: [
      'Keep inlet temperature < 45 °C; elevated temperatures sharply lower adsorption capacity and increase bed fire risk with ketones.',
    ],
    references: [
      'Jonas, L. A., & Rehrmann, J. A. (1973). Predictive equations in gas adsorption kinetics. Carbon.',
      'Wood, G. O. (2002). Estimating service lives of organic vapor cartridges.',
    ],
    testCases: CARBON_TEST_CASES,
    simulate: simulateCarbonAdsorber,
  },
  fgd: {
    id: 'fgd',
    name: 'Flue Gas Desulfurization (FGD)',
    shortName: 'FGD',
    category: 'gaseous',
    pollutantTarget: 'Sulfur Dioxide (SO₂)',
    tagline: 'Wet limestone spray absorber & gypsum oxidation',
    description:
      'Sprays finely atomized limestone (CaCO₃) slurry counter-current to hot boiler flue gas inside an open spray tower, neutralizing SO₂ into sulfite/sulfate and producing commercial gypsum.',
    operatingPrinciples:
      'Spray-zone NTU mass transfer with slurry pH alkalinity factor and limestone stoichiometry.',
    components: FGD_COMPONENTS,
    parameters: FGD_PARAMETERS,
    presets: FGD_PRESETS,
    equations: FGD_EQUATIONS,
    assumptions: [
      'Forced oxidation air converts absorbed sulfite completely to gypsum (CaSO₄·2H₂O).',
      'Fly ash particulate largely removed upstream so ash alkalinity is secondary.',
    ],
    validityNotes: [
      'Maintain slurry pH in 5.2–6.0 window; > 6.1 risks scaling, < 4.8 drops SO₂ capture.',
    ],
    references: [
      'Srivastava, R. K. (2000). Controlling SO₂ Emissions: A Review of Technologies. US EPA.',
    ],
    testCases: FGD_TEST_CASES,
    simulate: simulateFgd,
  },
  scr: {
    id: 'scr',
    name: 'Selective Catalytic Reduction (SCR)',
    shortName: 'SCR',
    category: 'gaseous',
    pollutantTarget: 'Nitrogen Oxides (NOx)',
    tagline: 'Ammonia-injected V₂O₅/TiO₂ honeycomb DeNOx reactor',
    description:
      'Injects ammonia upstream of vanadia-titania honeycomb catalyst beds operating around 300–400 °C, selectively reducing NO and NO₂ into harmless N₂ and H₂O.',
    operatingPrinciples:
      'Space-velocity catalytic kinetics across temperature activity window with stoichiometric NH₃/NOx balance.',
    components: SCR_COMPONENTS,
    parameters: SCR_PARAMETERS,
    presets: SCR_PRESETS,
    equations: SCR_EQUATIONS,
    assumptions: [
      'Uniform NH₃/NOx mixing distribution upstream of first catalyst layer.',
      'Fresh/active V₂O₅-WO₃/TiO₂ honeycomb catalyst without severe sulfur poisoning.',
    ],
    validityNotes: [
      'Operate within 290–410 °C window to avoid ammonium bisulfate fouling (<280 °C) or sintering (>430 °C).',
    ],
    references: [
      'Heck, R. M., Farrauto, R. J., & Gulati, S. T. (2009). Catalytic Air Pollution Control.',
    ],
    testCases: SCR_TEST_CASES,
    simulate: simulateScr,
  },
  thermal_oxidizer: {
    id: 'thermal_oxidizer',
    name: 'Thermal Oxidizer (TO / RTO)',
    shortName: 'Thermal Ox',
    category: 'gaseous',
    pollutantTarget: 'VOCs, HAPs & Carbon Monoxide',
    tagline: 'High-temperature Arrhenius oxidation & heat recovery',
    description:
      'Destroys volatile organic compounds and CO via high-temperature combustion (760–950 °C) with sufficient residence time and excess oxygen, using recuperative or regenerative heat recovery to minimize fuel burn.',
    operatingPrinciples:
      'Arrhenius first-order hydrocarbon destruction kinetics coupled with thermal energy balance.',
    components: THERMAL_OXIDIZER_COMPONENTS,
    parameters: THERMAL_OXIDIZER_PARAMETERS,
    presets: THERMAL_OXIDIZER_PRESETS,
    equations: THERMAL_OXIDIZER_EQUATIONS,
    assumptions: [
      'Well-mixed combustion zone (high turbulence) at nominal chamber temperature.',
      'Representative VOC Lower Heating Value of 42 MJ/kg.',
    ],
    validityNotes: [
      'Inlet VOC must remain below 25% of Lower Explosive Limit (LEL) unless equipped with strict LEL monitors.',
    ],
    references: [
      'US EPA Air Pollution Control Cost Manual — Section 3.2: VOC Controls (Thermal Incinerators).',
    ],
    testCases: THERMAL_OXIDIZER_TEST_CASES,
    simulate: simulateThermalOxidizer,
  },
};

export const DEVICE_LIST: DeviceDefinition[] = Object.values(DEVICE_REGISTRY);

export function getDefaultParams(deviceId: DeviceId): ParameterValues {
  const def = DEVICE_REGISTRY[deviceId];
  const out: ParameterValues = {};
  for (const p of def.parameters) {
    out[p.key] = p.defaultValue;
  }
  return out;
}
