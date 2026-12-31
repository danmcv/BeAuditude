# Draws the Functions page: a hand-drawn bubble tree with the head on top and the tools below.
# Edit the lists, then run:  python tools/functions_tree.py functions.html
import math, random, sys, io

random.seed(11)
INK, SOFT, W, H = '#1A1A1A', '#8A8578', 790, 760
HEAD = dict(x=395, y=92, r=54, label='Open Graft', note='the manifesto', href='graft.html')
# Every bubble: id, label, x, y, r, href (None = not linked), kind: tool (scribbled), later (dotted), joint (small ring)
NODES = [
    ('engines', 'Engines', 230, 250, 22, None, 'joint'),
    ('coc', 'COC', 580, 250, 22, None, 'joint'),
    ('circuit', 'Circuit workbench', 150, 400, 40, 'graft/circuit/', 'tool'),
    ('loop', 'Process loops', 310, 400, 40, 'graft/loops/', 'tool'),
    ('logic', 'Logic', 130, 535, 26, None, 'later'),
    ('emf', 'EMF', 230, 535, 26, None, 'later'),
    ('roads', 'Road maps', 330, 535, 26, None, 'later'),
    ('collector', 'Collector', 500, 400, 34, None, 'later'),
    ('views', 'Views', 630, 400, 22, None, 'joint'),
    ('reading', 'Reading graph', 630, 520, 40, 'graft/reading/', 'tool'),
]
EDGES = [('head', 'engines'), ('head', 'coc'), ('engines', 'circuit'), ('engines', 'loop'), ('engines', 'logic'), ('engines', 'emf'),
         ('engines', 'roads'), ('coc', 'collector'), ('coc', 'views'), ('views', 'reading')]
NOTES = {'collector': 'the graph builder', 'views': 'filter and view'}
BLOOM = dict(x=395, y=672, rx=370, ry=56, label='Bloom', note='the library everything grows from',
             demo=('Growing diagrams', 'graft/diagrams/', 108, 672))
j = lambda a: random.uniform(-a, a)

def smooth(p):
    d = 'M%.1f %.1f' % p[0]
    for i in range(1, len(p) - 1):
        d += ' Q%.1f %.1f %.1f %.1f' % (p[i][0], p[i][1], (p[i][0] + p[i+1][0]) / 2, (p[i][1] + p[i+1][1]) / 2)
    return d + ' L%.1f %.1f' % p[-1]

def ring(cx, cy, r, turns=1.12):
    n, a0, pts = 14, random.uniform(0, 6.28), []
    rx, ry, tilt = r * random.uniform(.96, 1.1), r * random.uniform(.9, 1.02), j(.3)
    for i in range(int(n * turns) + 1):
        a, d = a0 + i * 6.283 / n, 1 + j(.04) + i * .004
        x, y = rx * d * math.cos(a), ry * d * math.sin(a)
        pts.append((cx + x * math.cos(tilt) - y * math.sin(tilt), cy + x * math.sin(tilt) + y * math.cos(tilt)))
    return smooth(pts)

def line(x1, y1, x2, y2, wob=2.4):
    return smooth([(x1 + (x2 - x1) * i / 4 + (j(1.5) if 0 < i < 4 else 0), y1 + (y2 - y1) * i / 4 + (j(wob) if 0 < i < 4 else 0)) for i in range(5)])

def edge(a, ra, b, rb):  # a line between two circles, stopping at their rims
    dx, dy = b[0] - a[0], b[1] - a[1]; d = math.hypot(dx, dy); ux, uy = dx / d, dy / d
    return line(a[0] + ux * (ra + 4), a[1] + uy * (ra + 4), b[0] - ux * (rb + 4), b[1] - uy * (rb + 4))

out, cid = [], 0
def hatch(cx, cy, r):
    global cid; cid += 1
    out.append('<clipPath id="h%d"><circle cx="%.1f" cy="%.1f" r="%d"/></clipPath><g clip-path="url(#h%d)" stroke-width="1.1" opacity=".7">' % (cid, cx, cy, r - 2, cid))
    for t in range(-r - 20, r + 20, 6): out.append('<path d="%s"/>' % line(cx + t - 14, cy + r + 2, cx + t + 14, cy - r - 2, 1.2))
    out.append('</g>')

def text(x, y, s, size=13, colour=INK, anchor='middle', weight='normal'):
    out.append('<text x="%.0f" y="%.0f" font-size="%s" text-anchor="%s" font-weight="%s" fill="%s" stroke="none">%s</text>' % (x, y, size, anchor, weight, colour, s))

out.append('<svg viewBox="0 0 %d %d" width="100%%" style="max-width:%dpx" role="img" aria-labelledby="tt" font-family="Courier New, Courier, monospace" fill="none" stroke="%s" stroke-linecap="round" stroke-linejoin="round">' % (W, H, W, INK))
out.append('<title id="tt">Open Graft at the top, linking to the manifesto. Below it two branches: Engines, with Circuit workbench and Process loops (Logic, EMF and Road maps not built), and COC, which splits into the Collector (not built) and Views, with the Reading graph. Under everything lies Bloom, the library everything grows from, with Growing diagrams on it.</title>')
hx, hy, hr = HEAD['x'], HEAD['y'], HEAD['r']
at = {n[0]: n for n in NODES}; at['head'] = ('head', '', hx, hy, hr, None, 'head')
# Bloom first: the root bed under everything, drawn as one wide wobbly bubble
b = BLOOM; pts = []
a0 = random.uniform(0, 6.28)
for i in range(28):
    a = a0 + i * 6.283 / 26; d = 1 + j(.02) + i * .0008
    pts.append((b['x'] + b['rx'] * d * math.cos(a), b['y'] + b['ry'] * d * math.sin(a)))
out.append('<path d="%s" stroke-width="2.6"/>' % smooth(pts))
text(b['x'] + 20, b['y'] - 6, b['label'], 17, INK, 'middle', 'bold')
text(b['x'] + 20, b['y'] + 16, b['note'], 12, SOFT)
lbl, href, dx, dy = b['demo']
out.append('<a href="%s"><g>' % href); hatch(dx, dy, 26)
out.append('<path d="%s" stroke-width="2"/>' % ring(dx, dy, 26))
text(dx + 36, dy + 5, lbl, 12, INK, 'start'); out.append('</g></a>')
# lines
for a, c in EDGES:
    A, C = at[a], at[c]; later = C[6] == 'later'
    out.append('<path d="%s" stroke-width="%s"%s/>' % (edge((A[2], A[3]), A[4], (C[2], C[3]), C[4]), '1.3' if later else '2', ' stroke="%s" stroke-dasharray="2 6"' % SOFT if later else ''))
# the head: a solid ring, and a dotted ring inside for the head engine that does not exist yet
out.append('<a href="%s"><g>' % HEAD['href'])
out.append('<path d="%s" stroke-width="2.4"/>' % ring(hx, hy, hr))
out.append('<path d="%s" stroke-width="1.2" stroke="%s" stroke-dasharray="3 5"/>' % (ring(hx, hy, hr - 12, 1.0), SOFT))
text(hx, hy + 5, HEAD['label'], 15, INK, 'middle', 'bold')
out.append('<path d="%s" stroke-width="1.4"/>' % line(hx + hr + 10, hy - 4, hx + hr + 62, hy - 14, 1.5))
text(hx + hr + 70, hy - 10, HEAD['note'] + ' &#8594;', 14, INK, 'start')
out.append('</g></a>')
text(hx + hr + 70, hy + 10, 'one head engine, later', 11, SOFT, 'start')
for nid, label, x, y, r, href, kind in NODES:
    x += j(3); y += j(4)
    if href: out.append('<a href="%s"><g>' % href)
    if kind == 'tool': hatch(x, y, r); out.append('<path d="%s" stroke-width="2.3"/>' % ring(x, y, r))
    elif kind == 'later': out.append('<path d="%s" stroke-width="1.3" stroke="%s" stroke-dasharray="3 5"/>' % (ring(x, y, r, 1.0), SOFT))
    else: out.append('<path d="%s" stroke-width="2"/>' % ring(x, y, r))
    if kind == 'joint':
        text(x + r + 10, y + 5, label, 13, INK, 'start', 'bold')
        if nid in NOTES: text(x + r + 10, y + 21, NOTES[nid], 11, SOFT, 'start')
    else:
        text(x, y + r + 20, label, 13 if kind == 'tool' else 12, INK if kind == 'tool' else SOFT)
        if nid in NOTES: text(x, y + r + 35, NOTES[nid], 11, SOFT)
    if href: out.append('</g></a>')
out.append('</svg>')
svg = '\n'.join(out)

page = '''<!DOCTYPE html>
<html>
    <head>
        <title>FUNCTIONS</title>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>a svg, svg a{cursor:pointer} svg a:hover path{stroke-width:3} svg a:focus-visible{outline:2px solid #1A1A1A}</style>
    </head>
    <body bgcolor="#F7F3E8" text="#1A1A1A" link="#1A1A1A" vlink="#6B6B6B" alink="#B00020">
        <font face="Courier New, Courier, monospace">
        <center>
            <h1>FUNCTIONS</h1>
            <p><b>Everything here is built as a graph. The engines make meaning from it.</b></p>
            <p>The tools of Open Graft. Press a bubble to open one.<br>
            COC is Cyberontocuration: where ideas come from. Bloom is the library under it all.<br>
            The top one opens the manifesto, until one head engine can switch between them all.</p>
            %s
            <p><font color="#8A8578">Scribbled in: open it. Dotted: not built yet.</font></p>
            <p><a href="tree.html">site tree</a> &nbsp; <a href="words.txt">the words</a> &nbsp; <a href="index.html">back?</a></p>
        </center>
        </font>
    </body>
</html>
''' % svg
io.open(sys.argv[1], 'w', encoding='utf-8', newline='\n').write(page)
print('wrote', sys.argv[1], len(page))
