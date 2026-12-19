import { notFound } from 'next/navigation';
import { connectDB } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';
import { requireOwnerSpot } from '@/lib/owner';
import { Spot, type ISpot } from '@/models/Spot';
import { MenuItem, type IMenuItem } from '@/models/MenuItem';
import { locationOf } from '@/lib/spot';
import { naira } from '@/lib/format';
import { appUrl } from '@/lib/appUrl';
import { menuUrl, qrDataUrl } from '@/lib/qr';
import { PrintButton } from '@/components/ClientBits';

export const metadata = { title: 'Print menu' };
export const dynamic = 'force-dynamic';

type SP = Promise<{ spot?: string; cols?: string; desc?: string; qr?: string; soldout?: string }>;

const TAG_LABEL: Record<string, string> = { chef: "Chef's pick", spicy: 'Spicy', vegetarian: 'Vegetarian', new: 'New', popular: 'Popular' };

/**
 * Printable A4 menu. Owners print their own spot; admins can print any spot with ?spot=<slug>.
 * The browser's print dialog saves it as a PDF ("Save as PDF").
 */
export default async function PrintMenuPage({ searchParams }: { searchParams: SP }) {
    const sp = await searchParams;
    const user = await getCurrentUser();
    let spot: ISpot | null;
    if (user?.role === 'admin' && sp.spot) {
        await connectDB();
        spot = await Spot.findOne({ slug: sp.spot }).lean<ISpot>();
        if (!spot) notFound();
    } else {
        spot = (await requireOwnerSpot()).spot.toObject() as ISpot;
    }

    const cols = sp.cols === '1' ? 1 : 2;
    const showDesc = sp.desc !== '0';
    const showQr = sp.qr !== '0';
    const showSoldOut = sp.soldout === '1';

    const all = await MenuItem.find({ spot: spot._id }).sort({ order: 1, createdAt: 1 }).lean<IMenuItem[]>();
    const items = showSoldOut ? all : all.filter((i) => i.available !== false);
    const order = spot.menuCategories?.length ? spot.menuCategories : [...new Set(items.map((i) => i.category))];
    const extra = [...new Set(items.map((i) => i.category))].filter((c) => !order.includes(c));
    const sections = [...order, ...extra].map((c) => ({ name: c, items: items.filter((i) => i.category === c) })).filter((s) => s.items.length);

    const url = menuUrl(await appUrl(), spot.slug);
    const qr = showQr ? await qrDataUrl(url) : null;
    const where = [spot.address, locationOf(spot)].filter(Boolean).join(', ');
    const metaParts = [where, spot.phone, spot.website?.replace(/^https?:\/\//, '').replace(/\/$/, '')].filter(Boolean) as string[];
    const note = spot.reservations?.note;
    const opt = (k: string, v: string) => {
        const q = new URLSearchParams({ ...(sp.spot ? { spot: sp.spot } : {}), cols: String(cols), desc: showDesc ? '1' : '0', qr: showQr ? '1' : '0', soldout: showSoldOut ? '1' : '0', [k]: v });
        return `?${q.toString()}`;
    };

    return (
        <div className="pm">
            <style>{`
                @page { size: A4; margin: 14mm 14mm 16mm; }
                .pm { background:#f3e6d8; min-height:100vh; color:#3b1d0e; font-family:'Jost',sans-serif; }
                .pm .bar { position:sticky; top:0; z-index:5; padding:12px 20px; background:#fff; display:flex; flex-wrap:wrap; gap:10px 18px; justify-content:space-between; align-items:center; box-shadow:0 2px 10px rgba(0,0,0,.06); }
                .pm .bar b { font-weight:700; }
                .pm .bar .opts { display:flex; flex-wrap:wrap; gap:6px; font-size:14px; }
                .pm .bar .opts a { padding:6px 12px; border-radius:20px; border:1px solid #eadbcb; color:#3b1d0e; text-decoration:none; }
                .pm .bar .opts a.on { background:#3b1d0e; color:#fff; border-color:#3b1d0e; }
                .pm .bar button { background:#e8590c; color:#fff; border:0; padding:10px 22px; border-radius:30px; font-weight:600; }
                .pm .bar .hint { width:100%; font-size:13px; color:#7a6358; }
                .pm .paper { background:#fff; max-width:210mm; margin:24px auto; padding:16mm 14mm; box-shadow:0 10px 40px rgba(59,29,14,.12); }
                .pm .head { text-align:center; padding-bottom:10mm; margin-bottom:8mm; border-bottom:2px solid #e8590c; }
                .pm .head img { height:70px; width:auto; margin-bottom:6px; }
                .pm .head h1 { font-family:'Fraunces',serif; font-style:italic; font-weight:600; font-size:40px; margin:0; line-height:1.1; }
                .pm .head .tag { font-family:'Fraunces',serif; font-style:italic; color:#c2410c; font-size:17px; margin-top:4px; }
                .pm .head .meta { font-size:12.5px; color:#7a6358; margin-top:8px; letter-spacing:.2px; }
                .pm .head .meta .nw { white-space:nowrap; }
                .pm .cols { column-count:${cols}; column-gap:12mm; }
                .pm section { margin-bottom:7mm; }
                .pm h2 { break-after:avoid; page-break-after:avoid; font-size:14px; letter-spacing:2.2px; text-transform:uppercase; color:#c2410c; font-weight:700; margin:0 0 3mm; padding-bottom:1.5mm; border-bottom:1px solid #f0e2d3; }
                .pm .it { break-inside:avoid; page-break-inside:avoid; margin-bottom:3mm; }
                .pm .row1 { display:flex; align-items:baseline; gap:6px; font-size:14px; font-weight:600; }
                .pm .row1 .lead { flex:1; border-bottom:1px dotted #c9b3a3; transform:translateY(-3px); min-width:12px; }
                .pm .row1 .p { font-weight:700; color:#c2410c; white-space:nowrap; }
                .pm .d { font-size:11.5px; color:#7a6358; line-height:1.35; margin-top:1px; }
                .pm .tg { font-size:9.5px; font-weight:700; text-transform:uppercase; letter-spacing:.6px; color:#e8590c; margin-left:4px; }
                .pm .so { font-size:9.5px; font-weight:700; text-transform:uppercase; color:#999; margin-left:4px; }
                .pm .foot { break-inside:avoid; page-break-inside:avoid; display:flex; align-items:center; gap:7mm; margin-top:6mm; padding-top:6mm; border-top:2px solid #e8590c; }
                .pm .foot img.q { width:30mm; height:30mm; }
                .pm .foot .t { font-size:12.5px; color:#7a6358; line-height:1.5; }
                .pm .foot .t b { color:#3b1d0e; font-size:15px; }
                .pm .foot img.dn { height:18px; width:auto; margin-top:6px; display:block; }
                @media print {
                    .pm { background:#fff; }
                    .pm .bar { display:none; }
                    .pm .paper { box-shadow:none; margin:0; padding:0; max-width:none; }
                    * { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
                }
                @media (max-width: 700px) { .pm .cols { column-count:1; } .pm .paper { padding:8mm 6mm; margin:12px; } }
            `}</style>

            <div className="bar">
                <b>{spot.name} — print or save as PDF</b>
                <div className="opts">
                    <a className={cols === 2 ? 'on' : ''} href={opt('cols', '2')}>2 columns</a>
                    <a className={cols === 1 ? 'on' : ''} href={opt('cols', '1')}>1 column</a>
                    <a className={showDesc ? 'on' : ''} href={opt('desc', showDesc ? '0' : '1')}>Descriptions</a>
                    <a className={showQr ? 'on' : ''} href={opt('qr', showQr ? '0' : '1')}>QR code</a>
                    <a className={showSoldOut ? 'on' : ''} href={opt('soldout', showSoldOut ? '0' : '1')}>Sold-out items</a>
                </div>
                <PrintButton />
                <div className="hint">To get a PDF, click Print and choose “Save as PDF” as the destination. {items.length} items in {sections.length} sections.</div>
            </div>

            <div className="paper">
                <div className="head">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {spot.logo && <img src={spot.logo} alt="" />}
                    <h1>{spot.name}</h1>
                    {spot.tagline && <div className="tag">{spot.tagline}</div>}
                    {metaParts.length > 0 && (
                        <div className="meta">
                            {metaParts.map((m, i) => (
                                <span key={i}>{i > 0 && '  ·  '}<span className={m === where ? undefined : 'nw'}>{m}</span></span>
                            ))}
                        </div>
                    )}
                </div>

                {sections.length ? (
                    <div className="cols">
                        {sections.map((s) => (
                            <section key={s.name}>
                                <h2>{s.name}</h2>
                                {s.items.map((i) => (
                                    <div className="it" key={String(i._id)}>
                                        <div className="row1">
                                            <span>
                                                {i.name}
                                                {(i.tags || []).filter((t) => TAG_LABEL[t]).map((t) => <span className="tg" key={t}>{TAG_LABEL[t]}</span>)}
                                                {i.available === false && <span className="so">Sold out</span>}
                                            </span>
                                            <span className="lead"></span>
                                            <span className="p">{naira(i.price)}</span>
                                        </div>
                                        {showDesc && i.description && <div className="d">{i.description}</div>}
                                    </div>
                                ))}
                            </section>
                        ))}
                    </div>
                ) : (
                    <p style={{ textAlign: 'center', color: '#7a6358' }}>This menu has no items yet.</p>
                )}

                <div className="foot">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {qr && <img className="q" src={qr} alt="QR code for the live menu" />}
                    <div className="t">
                        <b>{qr ? 'Scan for the live menu' : 'See the live menu'}</b>
                        <br />
                        Book a table and rate your visit at {url.replace(/^https?:\/\//, '')}
                        {note && <><br />{note}</>}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className="dn" src="/images/logo.png" alt="Diner.ng" />
                    </div>
                </div>
            </div>
        </div>
    );
}
