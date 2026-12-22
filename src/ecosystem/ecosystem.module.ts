import { Module } from '@nestjs/common';
import { MaintenanceModule } from 'src/maintenance/maintenance.module';
import { EcosystemCoreModule } from './ecosystem-core.module';
import { EcosystemController } from './ecosystem.controller';

@Module({
  imports: [EcosystemCoreModule, MaintenanceModule],
  controllers: [EcosystemController],
  exports: [EcosystemCoreModule],
})
export class EcosystemModule {}
