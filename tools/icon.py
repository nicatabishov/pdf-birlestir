from PIL import Image, ImageDraw
S=1024; im=Image.new("RGB",(S,S),"#b3001b"); d=ImageDraw.Draw(im)
d.rounded_rectangle((250,220,590,660),36,fill="#ef9aa6")
d.rounded_rectangle((340,290,680,730),36,fill="#f7ccd2",outline="#b3001b",width=14)
d.rounded_rectangle((430,360,770,800),36,fill="#ffffff",outline="#b3001b",width=14)
for y,w in((470,210),(550,210),(630,130)): d.rounded_rectangle((495,y,495+w,y+30),15,fill="#b3001b")
for n in(192,512): im.resize((n,n),Image.LANCZOS).save(f"icon-{n}.png")
im.resize((256,256),Image.LANCZOS).save("tools/pdf-birlestir.ico",sizes=[(16,16),(32,32),(48,48),(256,256)])
