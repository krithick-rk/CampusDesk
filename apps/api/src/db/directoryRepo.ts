import type {
  CategoryDto,
  CategorySummaryDto,
  DepartmentDto,
  DepartmentSummaryDto,
} from '@campusdesk/shared';
import type { DatabaseHandle } from './connection.js';

interface DepartmentRow {
  id: string;
  code: string;
  name: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface CategoryRow {
  id: string;
  name: string;
  is_active: number;
  created_at: string;
}

function mapDepartment(row: DepartmentRow): DepartmentDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCategory(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    name: row.name,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

export function listActiveDepartments(db: DatabaseHandle): DepartmentSummaryDto[] {
  return db
    .prepare(`
      SELECT id, code, name
      FROM departments
      WHERE is_active = 1
      ORDER BY code ASC
    `)
    .all() as DepartmentSummaryDto[];
}

export function listAllDepartments(db: DatabaseHandle): DepartmentDto[] {
  const rows = db
    .prepare(`
      SELECT id, code, name, is_active, created_at, updated_at
      FROM departments
      ORDER BY code ASC
    `)
    .all() as DepartmentRow[];

  return rows.map(mapDepartment);
}

export function findDepartmentById(db: DatabaseHandle, id: string): DepartmentDto | null {
  const row = db
    .prepare(`
      SELECT id, code, name, is_active, created_at, updated_at
      FROM departments
      WHERE id = ?
      LIMIT 1
    `)
    .get(id) as DepartmentRow | undefined;

  return row ? mapDepartment(row) : null;
}

export function findActiveDepartmentById(
  db: DatabaseHandle,
  id: string,
): DepartmentSummaryDto | null {
  const row = db
    .prepare(`
      SELECT id, code, name
      FROM departments
      WHERE id = ? AND is_active = 1
      LIMIT 1
    `)
    .get(id) as DepartmentSummaryDto | undefined;

  return row ?? null;
}

export function createDepartment(
  db: DatabaseHandle,
  params: { id: string; code: string; name: string; nowIso: string },
): DepartmentDto {
  db.prepare(`
    INSERT INTO departments (id, code, name, is_active, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?)
  `).run(params.id, params.code, params.name, params.nowIso, params.nowIso);

  return {
    id: params.id,
    code: params.code,
    name: params.name,
    isActive: true,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

export function updateDepartment(
  db: DatabaseHandle,
  id: string,
  params: { code: string; name: string; isActive: boolean; nowIso: string },
): DepartmentDto | null {
  db.prepare(`
    UPDATE departments
    SET code = ?, name = ?, is_active = ?, updated_at = ?
    WHERE id = ?
  `).run(params.code, params.name, params.isActive ? 1 : 0, params.nowIso, id);

  return findDepartmentById(db, id);
}

export function listActiveCategories(db: DatabaseHandle): CategorySummaryDto[] {
  return db
    .prepare(`
      SELECT id, name
      FROM complaint_categories
      WHERE is_active = 1
      ORDER BY name ASC
    `)
    .all() as CategorySummaryDto[];
}

export function listAllCategories(db: DatabaseHandle): CategoryDto[] {
  const rows = db
    .prepare(`
      SELECT id, name, is_active, created_at
      FROM complaint_categories
      ORDER BY name ASC
    `)
    .all() as CategoryRow[];

  return rows.map(mapCategory);
}

export function findCategoryById(db: DatabaseHandle, id: string): CategoryDto | null {
  const row = db
    .prepare(`
      SELECT id, name, is_active, created_at
      FROM complaint_categories
      WHERE id = ?
      LIMIT 1
    `)
    .get(id) as CategoryRow | undefined;

  return row ? mapCategory(row) : null;
}

export function findActiveCategoryById(
  db: DatabaseHandle,
  id: string,
): CategorySummaryDto | null {
  const row = db
    .prepare(`
      SELECT id, name
      FROM complaint_categories
      WHERE id = ? AND is_active = 1
      LIMIT 1
    `)
    .get(id) as CategorySummaryDto | undefined;

  return row ?? null;
}

export function createCategory(
  db: DatabaseHandle,
  params: { id: string; name: string; nowIso: string },
): CategoryDto {
  db.prepare(`
    INSERT INTO complaint_categories (id, name, is_active, created_at)
    VALUES (?, ?, 1, ?)
  `).run(params.id, params.name, params.nowIso);

  return {
    id: params.id,
    name: params.name,
    isActive: true,
    createdAt: params.nowIso,
  };
}

export function updateCategory(
  db: DatabaseHandle,
  id: string,
  params: { name: string; isActive: boolean },
): CategoryDto | null {
  db.prepare(`
    UPDATE complaint_categories
    SET name = ?, is_active = ?
    WHERE id = ?
  `).run(params.name, params.isActive ? 1 : 0, id);

  return findCategoryById(db, id);
}
