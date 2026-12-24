import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { normalizeCatalogName } from '../common/identifiers.js';
import { PrismaPlatformService } from '../platform/prisma-platform.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateCatalogItemDto, ListCatalogQueryDto, UpdateCatalogItemDto } from './dto/catalog.dto.js';

type CatalogKind =
  | 'specialization'
  | 'qualification'
  | 'relationship'
  | 'pause-reason'
  | 'condition'
  | 'chief-complaint'
  | 'exam-finding';

export type HybridConditionResult = {
  id: string;
  name: string;
  icd10Code: string | null;
  category: string | null;
  source: 'catalog' | 'nlm';
};

@Injectable()
export class CatalogsService {
  constructor(
    private readonly prisma: PrismaPlatformService,
    private readonly audit: AuditService,
  ) { }

  async listAdmin(kind: CatalogKind, query: ListCatalogQueryDto = {}) {
    const limit = Math.min(Math.max(query.limit ?? 10, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const where = {
      ...(query.q?.trim()
        ? { name: { contains: query.q.trim(), mode: 'insensitive' as const } }
        : {}),
      ...(query.status === 'ACTIVE' ? { active: true } : {}),
      ...(query.status === 'INACTIVE' ? { active: false } : {}),
    };
    const orderBy = [{ active: 'desc' as const }, { name: 'asc' as const }];
    if (kind === 'specialization') {
      const [total, items, activeCount, inactiveCount] = await this.prisma.$transaction([
        this.prisma.specialization.count({ where }),
        this.prisma.specialization.findMany({ where, orderBy, skip: offset, take: limit }),
        this.prisma.specialization.count({ where: { active: true } }),
        this.prisma.specialization.count({ where: { active: false } }),
      ]);
      return { items, total, limit, offset, activeCount, inactiveCount, totalAll: activeCount + inactiveCount };
    }
    if (kind === 'qualification') {
      const [total, items, activeCount, inactiveCount] = await this.prisma.$transaction([
        this.prisma.qualification.count({ where }),
        this.prisma.qualification.findMany({ where, orderBy, skip: offset, take: limit }),
        this.prisma.qualification.count({ where: { active: true } }),
        this.prisma.qualification.count({ where: { active: false } }),
      ]);
      return { items, total, limit, offset, activeCount, inactiveCount, totalAll: activeCount + inactiveCount };
    }
    if (kind === 'relationship') {
      const [total, items, activeCount, inactiveCount] = await this.prisma.$transaction([
        this.prisma.relationship.count({ where }),
        this.prisma.relationship.findMany({ where, orderBy, skip: offset, take: limit }),
        this.prisma.relationship.count({ where: { active: true } }),
        this.prisma.relationship.count({ where: { active: false } }),
      ]);
      return { items, total, limit, offset, activeCount, inactiveCount, totalAll: activeCount + inactiveCount };
    }
    if (kind === 'pause-reason') {
      const [total, items, activeCount, inactiveCount] = await this.prisma.$transaction([
        this.prisma.pauseReason.count({ where }),
        this.prisma.pauseReason.findMany({ where, orderBy, skip: offset, take: limit }),
        this.prisma.pauseReason.count({ where: { active: true } }),
        this.prisma.pauseReason.count({ where: { active: false } }),
      ]);
      return { items, total, limit, offset, activeCount, inactiveCount, totalAll: activeCount + inactiveCount };
    }
    if (kind === 'chief-complaint') {
      const [total, items, activeCount, inactiveCount] = await this.prisma.$transaction([
        this.prisma.chiefComplaint.count({ where }),
        this.prisma.chiefComplaint.findMany({ where, orderBy, skip: offset, take: limit }),
        this.prisma.chiefComplaint.count({ where: { active: true } }),
        this.prisma.chiefComplaint.count({ where: { active: false } }),
      ]);
      return { items, total, limit, offset, activeCount, inactiveCount, totalAll: activeCount + inactiveCount };
    }
    if (kind === 'exam-finding') {
      const [total, items, activeCount, inactiveCount] = await this.prisma.$transaction([
        this.prisma.examinationFinding.count({ where }),
        this.prisma.examinationFinding.findMany({ where, orderBy, skip: offset, take: limit }),
        this.prisma.examinationFinding.count({ where: { active: true } }),
        this.prisma.examinationFinding.count({ where: { active: false } }),
      ]);
      return { items, total, limit, offset, activeCount, inactiveCount, totalAll: activeCount + inactiveCount };
    }
    const conditionWhere = {
      ...(query.q?.trim()
        ? {
            OR: [
              { name: { contains: query.q.trim(), mode: 'insensitive' as const } },
              { icd10Code: { contains: query.q.trim(), mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(query.status === 'ACTIVE' ? { active: true } : {}),
      ...(query.status === 'INACTIVE' ? { active: false } : {}),
    };
    const [total, items, activeCount, inactiveCount] = await this.prisma.$transaction([
      this.prisma.medicalCondition.count({ where: conditionWhere }),
      this.prisma.medicalCondition.findMany({ where: conditionWhere, orderBy, skip: offset, take: limit }),
      this.prisma.medicalCondition.count({ where: { active: true } }),
      this.prisma.medicalCondition.count({ where: { active: false } }),
    ]);
    return { items, total, limit, offset, activeCount, inactiveCount, totalAll: activeCount + inactiveCount };
  }

  async searchActive(kind: CatalogKind, q?: string, limit = 50) {
    const take = Math.min(Math.max(limit, 1), 100);
    const where = {
      active: true,
      ...(q?.trim()
        ? { name: { contains: q.trim(), mode: 'insensitive' as const } }
        : {}),
    };
    if (kind === 'specialization') {
      return this.prisma.specialization.findMany({
        where,
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true },
      });
    }
    if (kind === 'qualification') {
      return this.prisma.qualification.findMany({
        where,
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true },
      });
    }
    if (kind === 'relationship') {
      return this.prisma.relationship.findMany({
        where,
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true },
      });
    }
    if (kind === 'pause-reason') {
      return this.prisma.pauseReason.findMany({
        where,
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true },
      });
    }
    if (kind === 'chief-complaint') {
      return this.prisma.chiefComplaint.findMany({
        where,
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true, category: true },
      });
    }
    if (kind === 'exam-finding') {
      return this.prisma.examinationFinding.findMany({
        where,
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true, category: true },
      });
    }
    return this.prisma.medicalCondition.findMany({
      where,
      orderBy: { name: 'asc' },
      take,
      select: { id: true, name: true, icd10Code: true, category: true },
    });
  }

  /**
   * Hybrid search: queries local platform MedicalCondition catalog first (prioritizing prefix
   * matches on name / ICD-10), and if fewer than 10 matches are found, falls back to NLM Clinical Tables API.
   */
  async searchConditionsHybrid(q?: string, limit = 30): Promise<HybridConditionResult[]> {
    const term = q?.trim() ?? '';
    const take = Math.min(Math.max(limit, 1), 50);

    let local: Array<{ id: string; name: string; icd10Code: string | null; category: string | null }>;
    if (!term) {
      local = await this.prisma.medicalCondition.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true, icd10Code: true, category: true },
      });
    } else {
      const prefixMatches = await this.prisma.medicalCondition.findMany({
        where: {
          active: true,
          OR: [
            { name: { startsWith: term, mode: 'insensitive' } },
            { icd10Code: { startsWith: term, mode: 'insensitive' } },
          ],
        },
        orderBy: { name: 'asc' },
        take,
        select: { id: true, name: true, icd10Code: true, category: true },
      });

      if (prefixMatches.length >= take) {
        local = prefixMatches;
      } else {
        const seenIds = prefixMatches.map((m) => m.id);
        const containsMatches = await this.prisma.medicalCondition.findMany({
          where: {
            active: true,
            ...(seenIds.length > 0 ? { id: { notIn: seenIds } } : {}),
            OR: [
              { name: { contains: term, mode: 'insensitive' } },
              { icd10Code: { contains: term, mode: 'insensitive' } },
            ],
          },
          orderBy: { name: 'asc' },
          take: take - prefixMatches.length,
          select: { id: true, name: true, icd10Code: true, category: true },
        });
        local = [...prefixMatches, ...containsMatches];
      }
    }

    const results: HybridConditionResult[] = local.map((item) => ({
      id: item.id,
      name: item.name,
      icd10Code: item.icd10Code,
      category: item.category,
      source: 'catalog',
    }));

    if (term.length < 1 || results.length >= 10) {
      return results;
    }

    const seenNames = new Set(results.map((r) => normalizeCatalogName(r.name)));
    try {
      const url = `https://clinicaltables.nlm.nih.gov/api/conditions/v3/search?terms=${encodeURIComponent(term)}&df=primary_name,icd10cm_codes&maxList=${Math.min(20, take)}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) return results;

      const payload = (await res.json()) as [
        number,
        string[],
        { primary_name?: string[]; icd10cm_codes?: string[] } | null,
        Array<[string, string?]>?,
      ];
      const rows = Array.isArray(payload?.[3]) ? payload[3] : [];
      const codes = Array.isArray(payload?.[1]) ? payload[1] : [];

      for (let i = 0; i < rows.length; i += 1) {
        const rawName = rows[i]?.[0]?.trim();
        if (!rawName) continue;
        const norm = normalizeCatalogName(rawName);
        if (seenNames.has(norm)) continue;
        seenNames.add(norm);

        const rawIcd = rows[i]?.[1]?.trim() || payload?.[2]?.icd10cm_codes?.[i]?.trim() || '';
        const firstIcd = rawIcd ? rawIcd.split(',')[0]?.trim() || null : null;

        results.push({
          id: `nlm:${codes[i] ?? norm}`,
          name: rawName,
          icd10Code: firstIcd,
          category: 'NLM Reference',
          source: 'nlm',
        });

        if (results.length >= take) break;
      }
    } catch {
      // Graceful offline/timeout fallback: return local catalog results only
    }

    return results;
  }

  async create(kind: CatalogKind, dto: CreateCatalogItemDto, actorId: string) {
    const name = dto.name.trim().replace(/\s+/g, ' ');
    if (!name) throw new BadRequestException('Name is required');
    const nameNormalized = normalizeCatalogName(name);
    try {
      let item;
      if (kind === 'specialization') {
        item = await this.prisma.specialization.create({
          data: { name, nameNormalized, active: true },
        });
      } else if (kind === 'qualification') {
        item = await this.prisma.qualification.create({
          data: { name, nameNormalized, active: true },
        });
      } else if (kind === 'relationship') {
        item = await this.prisma.relationship.create({
          data: { name, nameNormalized, active: true },
        });
      } else if (kind === 'pause-reason') {
        item = await this.prisma.pauseReason.create({
          data: { name, nameNormalized, active: true },
        });
      } else if (kind === 'chief-complaint') {
        item = await this.prisma.chiefComplaint.create({
          data: { name, nameNormalized, category: dto.category?.trim() || null, active: true },
        });
      } else if (kind === 'exam-finding') {
        item = await this.prisma.examinationFinding.create({
          data: { name, nameNormalized, category: dto.category?.trim() || null, active: true },
        });
      } else {
        item = await this.prisma.medicalCondition.create({
          data: {
            name,
            nameNormalized,
            icd10Code: dto.icd10Code?.trim() || null,
            category: dto.category?.trim() || null,
            active: true,
          },
        });
      }
      await this.audit.record({
        actorId,
        action: `${kind}.created`,
        targetType: kind,
        targetId: item.id,
        metadata: { name },
      });
      return item;
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException(`This ${kind} already exists`);
      }
      throw error;
    }
  }

  async update(kind: CatalogKind, id: string, dto: UpdateCatalogItemDto, actorId: string) {
    let existing;
    if (kind === 'specialization') {
      existing = await this.prisma.specialization.findUnique({ where: { id } });
    } else if (kind === 'qualification') {
      existing = await this.prisma.qualification.findUnique({ where: { id } });
    } else if (kind === 'relationship') {
      existing = await this.prisma.relationship.findUnique({ where: { id } });
    } else if (kind === 'pause-reason') {
      existing = await this.prisma.pauseReason.findUnique({ where: { id } });
    } else if (kind === 'chief-complaint') {
      existing = await this.prisma.chiefComplaint.findUnique({ where: { id } });
    } else if (kind === 'exam-finding') {
      existing = await this.prisma.examinationFinding.findUnique({ where: { id } });
    } else {
      existing = await this.prisma.medicalCondition.findUnique({ where: { id } });
    }
    if (!existing) throw new NotFoundException('Catalog item not found');

    const data: {
      name?: string;
      nameNormalized?: string;
      icd10Code?: string | null;
      category?: string | null;
      active?: boolean;
    } = {};
    if (dto.name != null) {
      const name = dto.name.trim().replace(/\s+/g, ' ');
      if (!name) throw new BadRequestException('Name is required');
      data.name = name;
      data.nameNormalized = normalizeCatalogName(name);
    }
    if (kind === 'condition') {
      if (dto.icd10Code !== undefined) data.icd10Code = dto.icd10Code.trim() || null;
      if (dto.category !== undefined) data.category = dto.category.trim() || null;
    } else if (kind === 'chief-complaint' || kind === 'exam-finding') {
      if (dto.category !== undefined) data.category = dto.category.trim() || null;
    }
    if (dto.active != null) data.active = dto.active;

    try {
      let item;
      if (kind === 'specialization') {
        item = await this.prisma.specialization.update({ where: { id }, data });
      } else if (kind === 'qualification') {
        item = await this.prisma.qualification.update({ where: { id }, data });
      } else if (kind === 'relationship') {
        item = await this.prisma.relationship.update({ where: { id }, data });
      } else if (kind === 'pause-reason') {
        item = await this.prisma.pauseReason.update({ where: { id }, data });
      } else if (kind === 'chief-complaint') {
        item = await this.prisma.chiefComplaint.update({ where: { id }, data });
      } else if (kind === 'exam-finding') {
        item = await this.prisma.examinationFinding.update({ where: { id }, data });
      } else {
        item = await this.prisma.medicalCondition.update({ where: { id }, data });
      }
      await this.audit.record({
        actorId,
        action: `${kind}.updated`,
        targetType: kind,
        targetId: id,
        metadata: data,
      });
      return item;
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException(`This ${kind} already exists`);
      }
      throw error;
    }
  }

  async requireActive(kind: CatalogKind, id: string) {
    let item;
    if (kind === 'specialization') {
      item = await this.prisma.specialization.findUnique({ where: { id } });
    } else if (kind === 'qualification') {
      item = await this.prisma.qualification.findUnique({ where: { id } });
    } else if (kind === 'relationship') {
      item = await this.prisma.relationship.findUnique({ where: { id } });
    } else if (kind === 'pause-reason') {
      item = await this.prisma.pauseReason.findUnique({ where: { id } });
    } else if (kind === 'chief-complaint') {
      item = await this.prisma.chiefComplaint.findUnique({ where: { id } });
    } else if (kind === 'exam-finding') {
      item = await this.prisma.examinationFinding.findUnique({ where: { id } });
    } else {
      item = await this.prisma.medicalCondition.findUnique({ where: { id } });
    }
    if (!item || !item.active) {
      throw new BadRequestException(`Invalid or inactive ${kind}`);
    }
    return item;
  }
}
