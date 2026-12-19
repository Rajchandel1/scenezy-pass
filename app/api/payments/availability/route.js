import {NextResponse} from 'next/server';
import {availability} from '../../../../lib/payments/index.mjs';
export const dynamic='force-dynamic';
export function GET(){return NextResponse.json(availability(),{headers:{'Cache-Control':'no-store'}});}
