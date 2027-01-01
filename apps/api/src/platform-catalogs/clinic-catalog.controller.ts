import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../auth/decorators.js';
import { CatalogsService } from './catalogs.service.js';

@Controller('clinic/catalog')
export class ClinicCatalogController {
  constructor(private readonly catalogs: CatalogsService) { }

  @Roles('clinic_manager')
  @Get('specializations')
  searchSpecializations(@Query('q') q?: string) {
    return this.catalogs.searchActive('specialization', q);
  }

  @Roles('clinic_manager')
  @Get('qualifications')
  searchQualifications(@Query('q') q?: string) {
    return this.catalogs.searchActive('qualification', q);
  }

  @Roles('clinic_manager', 'clinic_receptionist')
  @Get('relationships')
  searchRelationships(@Query('q') q?: string) {
    return this.catalogs.searchActive('relationship', q);
  }

  @Roles('clinic_manager', 'clinic_receptionist')
  @Get('pause-reasons')
  searchPauseReasons(@Query('q') q?: string) {
    return this.catalogs.searchActive('pause-reason', q);
  }

  @Roles('clinic_doctor', 'clinic_manager')
  @Get('conditions')
  searchConditions(@Query('q') q?: string) {
    return this.catalogs.searchConditionsHybrid(q);
  }

  @Roles('clinic_doctor', 'clinic_manager')
  @Get('chief-complaints')
  searchChiefComplaints(@Query('q') q?: string) {
    return this.catalogs.searchActive('chief-complaint', q, 100);
  }

  @Roles('clinic_doctor', 'clinic_manager')
  @Get('exam-findings')
  searchExamFindings(@Query('q') q?: string) {
    return this.catalogs.searchActive('exam-finding', q, 100);
  }

  @Roles('clinic_manager', 'clinic_receptionist')
  @Get('banks')
  searchBanks(@Query('q') q?: string) {
    return this.catalogs.searchActive('bank', q, 100);
  }
}
