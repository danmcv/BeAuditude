import io, random, math, re, sys
random.seed(7)
LANES = [
 ('Bloom', [('steps',1),('ghosts',1),('eggs',1),('settle',1),('a tray per|engine',0),('egg moves|between graphs',0)]),
 ('Workbench', [('click it',1),('three views',1),('read a|picture',1),('fold a busy|junction',1),('graphs on|a shelf',2),('all tools,|one screen',0)]),
 ('Circuit', [('rest, sweep,|time',1),('agrees with|the bench',1),('more|transistors',1),('hunt',2),('spread',2),('outside|folders',2)]),
 ('Loop', [('runs',1),('says when|it sings',1),('blocks open',1),('one plug',0),('drawn with|Bloom',0),('an egg|crosses over',0)]),
 ('Cyberonto-|curation', [('reading|graph',1),('reading|spiral',1),('shares a|graph',0)]),
 ('Road maps', [('goals',0),('deadlines',0),('branches',0)]),
 ('Logic', [('true or not',0),('what follows',0)]),
 ('EMF', [('coils',0),('power',0)]),
]
X0, DX, LH, R, W = 170, 98, 104, 25, 770
INK = '#1A1A1A'
j = lambda a: random.uniform(-a, a)
def blob(cx, cy, r, turns=1.12):
    # one pen stroke that goes round a little more than once, so the ends overlap like a hand-drawn ring
    n = 14; a0 = random.uniform(0, 6.28); pts = []
    rx, ry = r * random.uniform(.95, 1.12), r * random.uniform(.88, 1.02); tilt = j(.35)
    for i in range(int(n * turns) + 1):
        a = a0 + i * 6.283 / n; d = 1 + j(.045) + i * .004
        x, y = rx * d * math.cos(a), ry * d * math.sin(a)
        pts.append((cx + x * math.cos(tilt) - y * math.sin(tilt), cy + x * math.sin(tilt) + y * math.cos(tilt)))
    return smooth(pts)
def smooth(p):
    d = 'M%.1f %.1f' % p[0]
    for i in range(1, len(p) - 1):
        mx, my = (p[i][0] + p[i+1][0]) / 2, (p[i][1] + p[i+1][1]) / 2
        d += ' Q%.1f %.1f %.1f %.1f' % (p[i][0], p[i][1], mx, my)
    return d + ' L%.1f %.1f' % p[-1]
def line(x1, y1, x2, y2, wob=2.2):
    n = 4; return smooth([(x1 + (x2 - x1) * i / n + (j(1) if 0 < i < n else 0), y1 + (y2 - y1) * i / n + (j(wob) if 0 < i < n else 0)) for i in range(n + 1)])
out = []; H = len(LANES) * LH + 10; cid = 0
out.append('<svg viewBox="0 0 %d %d" width="100%%" style="max-width:%dpx" role="img" aria-label="Road map drawn as rows of bubbles. Bloom 4 of 6 built. Workbench 4 of 6. Circuit 3 of 6, with three next. Loop 3 of 6. Cyberontocuration 2 of 3. Road maps, Logic and EMF not started." font-family="Segoe Print, Bradley Hand, Comic Sans MS, cursive" fill="none" stroke="%s" stroke-linecap="round" stroke-linejoin="round">' % (W, H, W, INK))
for li, (name, ms) in enumerate(LANES):
    cy = 44 + li * LH + j(3)
    for k, part in enumerate(name.split('|')):
        out.append('<text x="12" y="%.0f" font-size="17" font-weight="bold" fill="%s" stroke="none">%s</text>' % (cy - 2 + k * 20 - (10 if '|' in name else 0), INK, part))
    done = sum(1 for m in ms if m[1] == 1)
    out.append('<text x="12" y="%.0f" font-size="12" fill="#6B6B6B" stroke="none">%d of %d</text>' % (cy + 20 + (10 if '|' in name else 0), done, len(ms)))
    cs = [(X0 + i * DX + j(5), cy + j(7)) for i in range(len(ms))]
    for i in range(len(cs) - 1):
        (x1, y1), (x2, y2) = cs[i], cs[i+1]; later = ms[i+1][1] == 0
        out.append('<path d="%s" stroke-width="%s"%s/>' % (line(x1 + R + 3, y1, x2 - R - 3, y2), '1.3' if later else '2', ' stroke-dasharray="2 6"' if later else ''))
    for (cx, cy2), (label, st) in zip(cs, ms):
        if st == 1:   # built: scribbled in
            cid += 1; out.append('<clipPath id="c%d"><circle cx="%.1f" cy="%.1f" r="%d"/></clipPath><g clip-path="url(#c%d)" stroke-width="1.1" opacity=".75">' % (cid, cx, cy2, R - 2, cid))
            for t in range(-R - 20, R + 20, 6): out.append('<path d="%s"/>' % line(cx + t - 14 + j(2), cy2 + R + 2, cx + t + 14 + j(2), cy2 - R - 2, 1.4))
            out.append('</g>')
            out.append('<path d="%s" stroke-width="2.2"/>' % blob(cx, cy2, R))
        elif st == 2: # next: ring drawn twice, with an arrow head inside
            out.append('<path d="%s" stroke-width="2"/>' % blob(cx, cy2, R))
            out.append('<path d="%s" stroke-width="1.2"/>' % blob(cx + j(1.5), cy2 + j(1.5), R - 5, 1.02))
            out.append('<path d="%s" stroke-width="2"/>' % smooth([(cx - 7 + j(1), cy2 - 8 + j(1)), (cx + 1, cy2 - 3), (cx + 8 + j(1), cy2 + j(1)), (cx + 1, cy2 + 4), (cx - 7 + j(1), cy2 + 8 + j(1))]))
        else:         # later: a faint dotted ring
            out.append('<path d="%s" stroke-width="1.3" stroke-dasharray="3 5" stroke="#6B6B6B"/>' % blob(cx, cy2, R, 1.0))
        for k, part in enumerate(label.split('|')):
            out.append('<text x="%.0f" y="%.0f" font-size="11.5" text-anchor="middle" fill="%s" stroke="none">%s</text>' % (cx, cy2 + R + 15 + k * 13, INK if st else '#6B6B6B', part))
out.append('</svg>')
svg = '\n'.join(out)
p = sys.argv[1]; s = io.open(p, encoding='utf-8', newline='').read()
new = '<!-- road map: drawn by a script from a short list, then pasted in -->\n' + svg
if '<!-- road map:' in s: s = re.sub(r'<!-- road map:.*?</svg>', lambda m: new, s, flags=re.S)
else: s, n = re.subn(r'<pre><font color="#1A1A1A">\s*BLOOM .*?</font></pre>', lambda m: new, s, flags=re.S); assert n == 1
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print(len(svg))
