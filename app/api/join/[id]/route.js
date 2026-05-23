import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';

function hashIp(ip) {
  if (!ip) return null;
  const salt = process.env.ANALYTICS_HASH_SALT || 'local-groups-directory';
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex');
}

export async function GET(request, { params }) {
  const admin = getSupabaseAdmin();

  if (!admin) {
    return NextResponse.json(
      { error: 'Join tracking is not configured. Add SUPABASE_SERVICE_ROLE_KEY or use the direct invite URL in demo mode.' },
      { status: 500 }
    );
  }

  const { data: group, error } = await admin
    .from('group_links')
    .select('id, invite_url, status')
    .eq('id', params.id)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!group || group.status !== 'approved') return NextResponse.json({ error: 'Group link not found.' }, { status: 404 });

  const forwardedFor = request.headers.get('x-forwarded-for') || '';
  const ip = forwardedFor.split(',')[0]?.trim() || request.headers.get('x-real-ip') || null;
  const userAgent = request.headers.get('user-agent') || null;

  await admin.from('group_clicks').insert({
    group_link_id: group.id,
    user_agent: userAgent,
    ip_hash: hashIp(ip),
  });

  await admin.rpc('increment_group_click_count', { target_group_id: group.id }).catch(async () => {
    const { data: latest } = await admin.from('group_links').select('click_count').eq('id', group.id).maybeSingle();
    await admin.from('group_links').update({ click_count: (latest?.click_count || 0) + 1 }).eq('id', group.id);
  });

  return NextResponse.redirect(group.invite_url, { status: 302 });
}
