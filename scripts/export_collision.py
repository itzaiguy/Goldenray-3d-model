import bpy
import json
from pathlib import Path
from mathutils import Vector

s=bpy.context.scene
# Use the model's evaluated world positions. Collision uses simple volumes around
# architectural elements and furniture groupings instead of decorative triangles.
blocks=(
    'Perimeter wall','Ground perimeter wall','Main left gallery return',
    'Setback wall behind the side passage','Passage end wall','White courtyard facade column',
    'White open-terrace column','White pier bordering brick','Brick wall mortar backing',
    'Boundary wall base','Boundary wall pier','Sign and gate pier','Swing gate backing',
    'Low planting edge opposite the entry swing','Left screen wall return',
    'Parking boundary masonry','Low rear property boundary','Rear boundary pier','Slender rear lobby column',
    'Lobby wall continuing','Lobby wall past','White counter front','Bar alcove back wall',
    'Short bar alcove','Stucco wall panel','Door shadow gap','Glazing recess',
    'Garden armchair base','Terrace armchair base','Lounge loveseat base',
    'Timber coffee-table surface','Walnut dining table top','Dining chair seat',
    'Street-side planting along the screen wall','Raised planter at the sign pier',
    'Tree planter inside the side wall','Green verge opposite the vehicle entry',
)
tile_floors=(
    'Ten-corner mapped ground slab','Paved hotel grounds','Ground gallery floor',
    'Raised covered terrace deck','Widened lobby floor','Pavilion side passage floor',
    'Rectangular courtyard lawn','Raised parking apron foundation','Grass joints in parking apron',
    'Concrete parking curb facing','Limestone terrace tile bed','Tile bed in the widened lobby',
    'Lobby arrival step','Continuous full-width terrace step',
    'Rear garden lawn','Grass verge','Garden-side step down','Paved driveway through the side entrance',
    'Floor inside the recessed bar',
)
floor_polygons={'Ten-corner mapped ground slab','Paved hotel grounds'}

def xyz(v):
    return [v.x,v.z,-v.y]
def short(v):
    return [round(a,4) for a in v]

data={'obstacles':[],'floors':[],'roof':[]}
for obj in s.objects:
    if obj.type!='MESH':
        continue
    points=[obj.matrix_world@Vector(co) for co in obj.bound_box]
    loc=[xyz(p) for p in points]
    y0=min(p[1] for p in loc)
    y1=max(p[1] for p in loc)
    if obj.name in floor_polygons or obj.name=='Ten-corner mapped roof fascia':
        highest=max(v.co.z for v in obj.data.vertices)
        polygon=next(p for p in obj.data.polygons if all(
            abs(obj.data.vertices[i].co.z-highest)<.0001 for i in p.vertices))
        ring=[xyz(obj.matrix_world@obj.data.vertices[i].co) for i in polygon.vertices]
        points2=[short((p[0],p[2])) for p in ring]
        if obj.name in floor_polygons:
            data['floors'].append({'name':obj.name,'y':round(y1,4),'polygon':points2})
        else:
            data['roof']=points2
    elif obj.name.startswith(tile_floors):
        data['floors'].append({'name':obj.name,'y':round(y1,4),'rect':short((
            min(p[0] for p in loc),max(p[0] for p in loc),min(p[2] for p in loc),max(p[2] for p in loc)))})
    if not obj.name.startswith(blocks) or y0>1.94 or y1<.30:
        continue
    lx=min(v[0] for v in obj.bound_box)
    ux=max(v[0] for v in obj.bound_box)
    ly=min(v[1] for v in obj.bound_box)
    uy=max(v[1] for v in obj.bound_box)
    axis_x=obj.matrix_world.to_3x3()@Vector((1,0,0))
    axis_y=obj.matrix_world.to_3x3()@Vector((0,1,0))
    c=xyz(sum(points,Vector())/8)
    # Furniture colliders span their legs and match each piece's tabletop or seat.
    if obj.name.startswith(('Walnut dining table top','Dining chair seat','Timber coffee-table surface')):
        y0=.484
    # Treat the pier and upper perforated section as part of the wall for
    # both player motion and the elevated third-person camera.
    if obj.name.startswith('Boundary wall base'):
        y1=1.96
    data['obstacles'].append({
        'name':obj.name,'center':short((c[0],c[2])),
        'axis':short((axis_x.normalized().x,-axis_x.normalized().y)),
        'half':short(((ux-lx)*axis_x.length/2,(uy-ly)*axis_y.length/2)),
        'vertical':short((y0,y1))
    })

# Tree trunks and the guest rooms stay solid as the player walks around the site.
for name,x,z,half,zhalf,y0,y1 in [
    ('Planted edge inside green boundary',22.06,2,.445,17.05,.08,2.63),
    ('Palm trunk at lawn',-6.26,5.23,.15,.15,.015,3.2),
    ('Frangipani trunk',-6.42,3.44,.13,.13,.15,3.3),
    ('Guest room interiors',3.92,-7.06,10.03,5.81,.31,3.15),
    ('Pavilion interior',8.25,14.02,6.48,3.03,.31,3.15),
]:
    data['obstacles'].append(dict(name=name,center=[x,z],axis=[1,0],half=[half,zhalf],vertical=[y0,y1]))
data['floors'].sort(key=lambda f:f['y'],reverse=True)
output = Path(__file__).resolve().parents[1] / 'site' / 'collision.json'
output.write_text(json.dumps(data, separators=(',', ':'))+'\n', encoding='utf-8')
print(f'Exported {len(data["obstacles"])} obstacles and {len(data["floors"])} floor surfaces')
