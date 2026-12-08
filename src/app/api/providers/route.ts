import { NextResponse } from 'next/server';
import { getServerProviderStatus } from '@/lib/llm/resolve-config';

export async function GET() {
  return NextResponse.json({
    serverConfigured: getServerProviderStatus(),
  });
}
