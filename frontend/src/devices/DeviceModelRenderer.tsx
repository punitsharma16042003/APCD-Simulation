import React from 'react';
import { DeviceId } from '../types/apcd';
import { DeviceModelProps } from './shared3d';
import { CycloneModel } from './cyclone/CycloneModel';
import { BaghouseModel } from './baghouse/BaghouseModel';
import { EspModel } from './esp/EspModel';
import { VenturiModel } from './venturi/VenturiModel';
import { SettlingModel } from './settling/SettlingModel';
import { PackedBedModel } from './packedBed/PackedBedModel';
import { CarbonAdsorberModel } from './carbonAdsorber/CarbonAdsorberModel';
import { FgdModel } from './fgd/FgdModel';
import { ScrModel } from './scr/ScrModel';
import { ThermalOxidizerModel } from './thermalOxidizer/ThermalOxidizerModel';

export const DeviceModelRenderer: React.FC<{ deviceId: DeviceId } & DeviceModelProps> = ({
  deviceId,
  ...props
}) => {
  switch (deviceId) {
    case 'cyclone':
      return <CycloneModel {...props} />;
    case 'baghouse':
      return <BaghouseModel {...props} />;
    case 'esp':
      return <EspModel {...props} />;
    case 'venturi':
      return <VenturiModel {...props} />;
    case 'settling':
      return <SettlingModel {...props} />;
    case 'packed_bed':
      return <PackedBedModel {...props} />;
    case 'carbon_adsorber':
      return <CarbonAdsorberModel {...props} />;
    case 'fgd':
      return <FgdModel {...props} />;
    case 'scr':
      return <ScrModel {...props} />;
    case 'thermal_oxidizer':
      return <ThermalOxidizerModel {...props} />;
    default:
      return <CycloneModel {...props} />;
  }
};
