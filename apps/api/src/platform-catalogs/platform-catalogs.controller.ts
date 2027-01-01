import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentSession, Roles } from '../auth/decorators.js';
import type { AuthenticatedSession } from '../auth/session.service.js';
import { CatalogsService } from './catalogs.service.js';
import {
  CreateCatalogItemDto,
  CreateLabTemplateDto,
  ListCatalogQueryDto,
  UpdateCatalogItemDto,
  UpdateLabTemplateDto,
} from './dto/catalog.dto.js';

@Controller('platform')
export class PlatformCatalogsController {
  constructor(private readonly catalogs: CatalogsService) { }

  @Roles('platform_admin')
  @Get('specializations')
  listSpecializations(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('specialization', query);
  }

  @Roles('platform_admin')
  @Post('specializations')
  createSpecialization(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('specialization', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('specializations/:id')
  updateSpecialization(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('specialization', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('qualifications')
  listQualifications(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('qualification', query);
  }

  @Roles('platform_admin')
  @Post('qualifications')
  createQualification(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('qualification', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('qualifications/:id')
  updateQualification(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('qualification', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('relationships')
  listRelationships(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('relationship', query);
  }

  @Roles('platform_admin')
  @Post('relationships')
  createRelationship(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('relationship', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('relationships/:id')
  updateRelationship(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('relationship', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('pause-reasons')
  listPauseReasons(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('pause-reason', query);
  }

  @Roles('platform_admin')
  @Post('pause-reasons')
  createPauseReason(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('pause-reason', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('pause-reasons/:id')
  updatePauseReason(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('pause-reason', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('conditions')
  listConditions(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('condition', query);
  }

  @Roles('platform_admin')
  @Post('conditions')
  createCondition(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('condition', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('conditions/:id')
  updateCondition(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('condition', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('chief-complaints')
  listChiefComplaints(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('chief-complaint', query);
  }

  @Roles('platform_admin')
  @Post('chief-complaints')
  createChiefComplaint(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('chief-complaint', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('chief-complaints/:id')
  updateChiefComplaint(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('chief-complaint', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('exam-findings')
  listExamFindings(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('exam-finding', query);
  }

  @Roles('platform_admin')
  @Post('exam-findings')
  createExamFinding(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('exam-finding', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('exam-findings/:id')
  updateExamFinding(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('exam-finding', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('banks')
  listBanks(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listAdmin('bank', query);
  }

  @Roles('platform_admin')
  @Post('banks')
  createBank(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCatalogItemDto,
  ) {
    return this.catalogs.create('bank', dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('banks/:id')
  updateBank(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
  ) {
    return this.catalogs.update('bank', id, dto, session.userId);
  }

  @Roles('platform_admin')
  @Get('lab-templates')
  listLabTemplates(@Query() query: ListCatalogQueryDto) {
    return this.catalogs.listLabTemplates(query);
  }

  @Roles('platform_admin')
  @Post('lab-templates')
  createLabTemplate(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateLabTemplateDto,
  ) {
    return this.catalogs.createLabTemplate(dto, session.userId);
  }

  @Roles('platform_admin')
  @Patch('lab-templates/:id')
  updateLabTemplate(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLabTemplateDto,
  ) {
    return this.catalogs.updateLabTemplate(id, dto, session.userId);
  }
}
