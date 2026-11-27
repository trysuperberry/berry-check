import { NextRequest, NextResponse } from 'next/server';
import { crawlSite } from '@/lib/crawler';

// Vercel Hobby plan: max 10s timeout. Keep crawl small.
export const maxDuration = 60; // Works on Pro, ignored on Hobby (stays 10s)

// Simple in-memory rate limiter
const rateLimiter = new Map<string, { count: number; resetAt: number }>();
const MAX_REQUESTS = 10;
const WINDOW_MS = 3600000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimiter.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimiter.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS) return false;
  entry.count++;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: 'Rate limit exceeded. Max 10 audits per hour.' }, { status: 429 });
    }

    const body = await request.json();
    const { url, mode = 'site', maxPages = 10 } = body;
    // Verify reCAPTCHA
    const { recaptchaToken } = body;
    if (!recaptchaToken) {
      return NextResponse.json({ error: 'Please complete the CAPTCHA verification.' }, { status: 400 });
    }
    const recaptchaRes = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${recaptchaToken}`,
    });
    const recaptchaData = await recaptchaRes.json();
    if (!recaptchaData.success) {
      return NextResponse.json({ error: 'CAPTCHA verification failed. Please try again.' }, { status: 403 });
    }


    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    let cleanUrl = url.trim();
    if (!cleanUrl.startsWith('http')) cleanUrl = `https://${cleanUrl}`;

    try { new URL(cleanUrl); } catch {
      return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 });
    }

    // Hobby plan has 10s limit, so cap pages low to avoid timeout
    const cappedMaxPages = Math.min(Math.max(1, maxPages), 15);

    const result = await crawlSite(cleanUrl, mode === 'page' ? 1 : cappedMaxPages);

    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('Audit error:', error);
    const message = error instanceof Error ? error.message : 'Audit failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
