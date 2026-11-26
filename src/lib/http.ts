import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export const errorJson = (status: number, message: string, extra: Record<string, unknown> = {}) =>
  json({ message, ...extra }, status);

export const unauthorized = () => errorJson(401, 'Chưa đăng nhập');
export const notFound = () => errorJson(404, 'Không tìm thấy');
export const invalid = (e: ZodError) => errorJson(400, 'Dữ liệu không hợp lệ', { issues: e.issues });

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
