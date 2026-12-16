"""Outlines 'UANTUMTEST' (Outfit) and places the black hole as the Q, as in the approved board 'Logo 3'."""
import json,sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
def build(w,ls,k=1.65,start=390,px=45,py=0,h=190):
    f=instantiateVariableFont(TTFont(sys.argv[1]),{'wght':w})
    U=f['head'].unitsPerEm;gs=f.getGlyphSet();cm=f.getBestCmap();e=100/U
    s=70*k/2/255;cy=h/2
    qx=px+(376-120)*s-0; x=qx+start*s;base=cy+35
    pen=SVGPathPen(gs,ntos=lambda v:f'{v:.1f}'.rstrip('0').rstrip('.'))
    last=0
    for c in 'UANTUMTEST':
        g=cm[ord(c)];gs[g].draw(TransformPen(pen,(e,0,0,-e,x,base)));last=x+gs[g].width*e;x=last+ls*100
    width=round(last+px-2)
    return dict(w=width,h=h,q=[round(qx-376*s,1),round(cy-424*s,1),round(900*s,1)],d=pen.getCommands())
R=dict(large=build(300,.16),small=build(430,.13,k=1.75,start=385,px=48,h=186))
json.dump(R,open('logo.json','w'));print({k:(v['w'],v['h'],v['q'],len(v['d'])) for k,v in R.items()})
