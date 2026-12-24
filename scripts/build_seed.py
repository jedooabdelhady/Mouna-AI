"""Builds the demo catalogue: 3 stores (A/B/C), 30 products made or sold in Egypt,
their per-store packs/prices/stock, and v0 consumption norms.
Writes supabase/seed/*.csv and supabase/seed.sql, and (with --images DIR) resizes product photos
from Open Food Facts into assets/products/<key>.jpg.

Prices are SIMULATED estimates for a demo (EGP, dated PRICE_DATE), not quotes from real shops.
Norms are v0 estimates (adult-male amount x FAO/WHO-style energy ratios), not survey data."""
import csv, json, os, sys, zlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRICE_DATE = '2026-12-01'
# 2026-12-05: standard packshots from Carrefour Egypt product pages (id = /p/<id>); the rest stay Open Food Facts
CARREFOUR_PHOTO = {'juhayna-milk': '12721', 'almarai-milk': '310889', 'almarai-choco-milk': '420789', 'juhayna-zabado': '70079', 'juhayna-rayeb': '12754', 'domty-feta': '36598', 'domty-white-light': '443214', 'el-doha-rice': '17997', 'regina-spaghetti': '17597', 'indomie-noodles': '32840', 'afia-corn-oil': '644800', 'isis-hibiscus': '37126', 'juhayna-apple-juice': '3694', 'nestle-pure-life': '34571', 'aquafina-water': '130667', 'pepsi-can': '390747', 'heinz-ketchup': '623765', 'heinz-mayonnaise': '18313', 'rashidi-halawa': '17573', 'americana-hummus': '649699', 'dolphin-tuna': '206204', 'tiger-chips': '629888', 'molto-magnum': '528055', 'hohos-cake': '638329', 'bisco-datto': '464891', 'fresca-wafer': '634464'}
PRICE_SRC = 'simulated estimate (demo), Egyptian retail range late 2026'
NORM_SRC = 'v0 estimate: adult-male daily amount x energy ratio (FAO/WHO/UNU 2004 style); not survey data'

STORES = [
  # slug, name_en, name_ar, area_en, area_ar, fee, min, max, opens, closes, login
  ('store-a', 'A', 'A', 'Smouha', 'سموحة', 15, 25, 40, '08:00', '02:00', 'store-a@mouna.app'),
  ('store-b', 'B', 'B', 'Bahary', 'بحري', 20, 20, 35, '07:00', '01:00', 'store-b@mouna.app'),
  ('store-c', 'C', 'C', 'Sidi Gaber', 'سيدي جابر', 10, 35, 55, '00:00', '23:59', 'store-c@mouna.app'),
]
L = lambda v: ('%g L' % v, '%g لتر' % v) if v >= 1 else ('%g ml' % (v * 1000), '%g مل' % (v * 1000))
KG = lambda v: ('%g kg' % v, '%g كيلو' % v) if v >= 1 else ('%g g' % (v * 1000), '%g جرام' % (v * 1000))
# key, barcode, brand_en, brand_ar, name_en, name_ar, cat, unit, shelf_days, adult_male_daily, packs A/B/C
# pack = (size, price) | (size, price, label_en, label_ar) | None (store does not carry it) ; 'OUT' suffix -> stock 0
P = [
 ('juhayna-milk','6223000350065','Juhayna','جهينة','Full cream milk','لبن كامل الدسم','dairy','L',120,.15,[(1,52),(1,49),(.5,27)]),
 ('almarai-milk','6223001874294','Almarai','المراعي','Full cream milk','حليب كامل الدسم','dairy','L',120,.15,[(1,50),(1,53),(1,48)]),
 ('almarai-choco-milk','6223001877165','Almarai','المراعي','Treats chocolate milk','حليب بالشوكولاتة تريتس','dairy','L',120,.03,[(.2,15),(.2,16),None]),
 ('juhayna-zabado','6222014351396','Juhayna','جهينة','Zabado drinking yogurt','زبادو زبادي للشرب','dairy','piece',21,.15,[(1,33,'440 ml bottle','زجاجة 440 مل'),(1,35,'440 ml bottle','زجاجة 440 مل'),(1,32,'440 ml bottle','زجاجة 440 مل')]),
 ('juhayna-rayeb','6222014301605','Juhayna','جهينة','Rayeb fermented milk','رايب','dairy','L',21,.03,[(.9,45),(.25,14),(.9,44)]),
 ('domty-feta','6223000757215','Domty','دومتي','Premium feta cheese','جبنة فيتا بريميوم','dairy','kg',60,.012,[(.5,75),(.25,40),(.5,72)]),
 ('domty-white-light','6223000752982','Domty','دومتي','Light white cheese','جبنة بيضاء لايت','dairy','kg',45,.01,[(.25,38),(.5,74),(.25,36)]),
 ('el-doha-rice','6223000660010','El Doha','الضحى','Egyptian rice','أرز مصري','staples','kg',365,.06,[(1,38),(5,180),(1,36)]),
 ('regina-spaghetti','6221022110025','Regina','ريجينا','Spaghetti','مكرونة إسباجتي','staples','kg',540,.03,[(.4,22),(1,52),(.4,21)]),
 ('indomie-noodles','5285000395140','Indomie','إندومي','Instant noodles','نودلز سريعة التحضير','staples','piece',240,.1,[(1,12,'Single pack','كيس واحد'),(5,55,'Pack of 5','5 أكياس'),(1,11.5,'Single pack','كيس واحد')]),
 ('afia-corn-oil','6223000263648','Afia','عافية','Corn oil','زيت ذرة','oils','L',365,.03,[(.8,115),(1.5,205),(.8,112)]),
 ('el-arosa-tea','6222002300337','El Arosa','العروسة','Black tea, 100 bags','شاي أسود 100 فتلة','drinks','piece',540,2,[(100,95,'Box of 100 bags','علبة 100 فتلة'),(25,28,'Box of 25 bags','علبة 25 فتلة'),(100,92,'Box of 100 bags','علبة 100 فتلة')]),
 ('isis-hibiscus','6223000470053','Isis','إيزيس','Organic hibiscus, 12 bags','كركديه أورجانيك 12 فتلة','drinks','piece',540,.2,[(12,35,'Box of 12 bags','علبة 12 فتلة'),(12,38,'Box of 12 bags','علبة 12 فتلة','OUT'),(12,34,'Box of 12 bags','علبة 12 فتلة')]),
 ('juhayna-apple-juice','6222014336188','Juhayna','جهينة','Apple juice','عصير تفاح','drinks','L',180,.05,[(1,40),(1,42),(.235,12)]),
 ('faragello-cocktail','6223000032053','Faragello','فرجللو','Fruit cocktail nectar','نكتار كوكتيل فواكه','drinks','L',180,.04,[(1,45),(1,43),(1,47)]),
 ('faragello-guava','6223000032022','Faragello','فرجللو','Guava nectar','نكتار جوافة','drinks','L',180,.03,[(1,45),None,(1,44)]),
 ('nestle-pure-life','6223001930501','Nestlé Pure Life','نستله بيور لايف','Drinking water','مياه شرب','drinks','L',365,.6,[(1.5,10),(.6,6),(1.5,9.5)]),
 ('aquafina-water','6223001360056','Aquafina','أكوافينا','Drinking water','مياه شرب','drinks','L',365,.6,[(1.5,9.5),(1.5,10),(.6,5.5)]),
 ('pepsi-can','6223001360063','Pepsi','بيبسي','Pepsi can','بيبسي كانز','drinks','piece',270,.2,[(1,17,'Can 320 ml','كانز 320 مل'),(6,96,'Pack of 6 cans','6 كانز'),(1,16,'Can 320 ml','كانز 320 مل')]),
 ('heinz-ketchup','6221033101289','Heinz','هاينز','Tomato ketchup','كاتشب طماطم','canned','kg',365,.006,[(.285,34),(.285,36),(.285,33)]),
 ('heinz-mayonnaise','6221033000612','Heinz','هاينز','Mayonnaise','مايونيز','canned','kg',240,.005,[(.31,48),(.31,46),(.31,50)]),
 ('rashidi-halawa','6223000055618','El Rashidi El Mizan','الرشيدي الميزان','Halawa','حلاوة طحينية','canned','kg',270,.01,[(.5,85),(.175,32),(.5,82)]),
 ('americana-hummus','6222027800188','Americana','أمريكانا','Hummus tahina','حمص بالطحينة','canned','piece',730,.05,[(1,32,'Can 400 g','علبة 400 جرام'),(1,30,'Can 400 g','علبة 400 جرام'),(1,33,'Can 400 g','علبة 400 جرام')]),
 ('dolphin-tuna','6224000529239','Dolphin','دولفين','Chunk light tuna','تونة قطع','canned','piece',1095,.08,[(1,65,'Can 185 g','علبة 185 جرام'),(1,62,'Can 185 g','علبة 185 جرام'),(3,180,'Pack of 3 cans','3 علب')]),
 ('chipsy-salt-vinegar','6221031002113','Chipsy','شيبسي','Salt & vinegar chips','شيبسي خل وملح','snacks','piece',120,.15,[(1,10,'Bag','كيس'),(1,10,'Bag','كيس'),(1,9,'Bag','كيس')]),
 ('tiger-chips','6222035205715','Tiger','تايجر','Excellence sweet chili chips','شيبس إكسلنس سويت تشيلي','snacks','piece',120,.05,[None,(1,15,'Bag','كيس'),(1,14,'Bag','كيس')]),
 ('molto-magnum','6223000495124','Molto (Edita)','مولتو (إيديتا)','Molto Magnum croissant','مولتو ماجنم','snacks','piece',60,.2,[(1,10,'Piece','قطعة'),(1,11,'Piece','قطعة'),(1,10,'Piece','قطعة')]),
 ('hohos-cake','6223000496022','Hohos (Edita)','هوهوز (إيديتا)','Hohos cake roll','هوهوز','snacks','piece',120,.15,[(1,7,'Piece','قطعة'),(1,7.5,'Piece','قطعة'),(1,7,'Piece','قطعة')]),
 ('bisco-datto','6222001103526','Bisco Misr','بسكو مصر','Datto date biscuits','بسكويت داتو بالعجوة','snacks','piece',180,.15,[(1,6,'Bar','قطعة'),(1,6,'Bar','قطعة'),(1,5.5,'Bar','قطعة')]),
 ('fresca-wafer','6223000498309','Fresca (Edita)','فريسكا (إيديتا)','Chocolate wafer bar','ويفر بالشوكولاتة','snacks','piece',270,.1,[(1,6,'Bar 35 g','قطعة 35 جرام'),(1,6.5,'Bar 35 g','قطعة 35 جرام'),(1,6,'Bar 35 g','قطعة 35 جرام')]),
]
assert len(P) == 30, len(P)

# 2026-12-05: variants (flavours, fat levels, sizes) grouped into product families.
# P2 has the same columns as P; barcode None (photo comes from Carrefour Egypt, see CARREFOUR_PHOTO).
WB = lambda ml: ('%d ml bottle' % ml, 'زجاجة %d مل' % ml)
SP = ('Single pack', 'كيس واحد'); BAG = ('Bag', 'كيس')
pk = lambda size, price, lab: (size, price, lab[0], lab[1])
P2 = [
 ('juhayna-milk-half',None,'Juhayna','جهينة','Half cream milk','لبن نصف دسم','dairy','L',120,.15,[(1,50),(1,47),(1,48)]),
 ('juhayna-milk-skim',None,'Juhayna','جهينة','Skimmed milk','لبن خالي الدسم','dairy','L',120,.15,[(1,51),None,(1,49)]),
 ('juhayna-milk-1-5',None,'Juhayna','جهينة','Full cream milk','لبن كامل الدسم','dairy','L',120,.15,[(1.5,74),(1.5,72),None]),
 ('juhayna-milk-200',None,'Juhayna','جهينة','Full cream milk','لبن كامل الدسم','dairy','L',120,.15,[(.2,12),(.2,12.5),(.2,11.5)]),
 ('almarai-milk-half',None,'Almarai','المراعي','Half cream milk','حليب نصف دسم','dairy','L',120,.15,[(1,48),(1,51),(1,47)]),
 ('almarai-milk-1-5',None,'Almarai','المراعي','Full cream milk','حليب كامل الدسم','dairy','L',120,.15,[(1.5,72),None,(1.5,70)]),
 ('zabado-peach',None,'Juhayna','جهينة','Zabado peach','زبادو خوخ','dairy','piece',21,.15,[pk(1,33,WB(440)),pk(1,35,WB(440)),pk(1,32,WB(440))]),
 ('zabado-mango',None,'Juhayna','جهينة','Zabado mango','زبادو مانجو','dairy','piece',21,.15,[pk(1,33,WB(440)),pk(1,35,WB(440)),None]),
 ('zabado-berry',None,'Juhayna','جهينة','Zabado mixed berry','زبادو توت','dairy','piece',21,.15,[pk(1,34,WB(440)),None,pk(1,33,WB(440))]),
 ('zabado-strawberry-220',None,'Juhayna','جهينة','Zabado strawberry','زبادو فراولة','dairy','piece',21,.15,[pk(1,18,WB(220)),pk(1,19,WB(220)),pk(1,17.5,WB(220))]),
 ('juhayna-rayeb-440',None,'Juhayna','جهينة','Rayeb fermented milk','رايب','dairy','L',21,.03,[(.44,24),(.44,25),(.44,23)]),
 ('juhayna-rayeb-220',None,'Juhayna','جهينة','Rayeb fermented milk','رايب','dairy','L',21,.03,[(.22,13),(.22,13.5),None]),
 ('indomie-vegetable',None,'Indomie','إندومي','Instant noodles, vegetable','نودلز خضار','staples','piece',240,.1,[pk(1,12,SP),pk(1,12.5,SP),pk(1,11.5,SP)]),
 ('indomie-curry',None,'Indomie','إندومي','Instant noodles, chicken curry','نودلز فراخ بالكاري','staples','piece',240,.1,[pk(1,12.5,SP),None,pk(1,12,SP)]),
 ('indomie-beef',None,'Indomie','إندومي','Instant noodles, beef','نودلز لحمة','staples','piece',240,.1,[pk(1,12,SP),pk(1,12.5,SP),None]),
 ('indomie-jumbo',None,'Indomie','إندومي','Instant noodles, chicken jumbo','نودلز فراخ جامبو','staples','piece',240,.1,[pk(1,16,('Jumbo pack','كيس جامبو')),pk(1,16.5,('Jumbo pack','كيس جامبو')),pk(1,15.5,('Jumbo pack','كيس جامبو'))]),
 ('chipsy-salt',None,'Chipsy','شيبسي','Salted chips','شيبسي ملح','snacks','piece',120,.15,[pk(1,10,BAG),pk(1,10,BAG),pk(1,9.5,BAG)]),
 ('chipsy-tomato',None,'Chipsy','شيبسي','Tomato chips','شيبسي طماطم','snacks','piece',120,.15,[pk(1,10,BAG),pk(1,10.5,BAG),pk(1,9.5,BAG)]),
 ('chipsy-cheese-onion',None,'Chipsy','شيبسي','Cheese & onion chips','شيبسي جبنة وبصل','snacks','piece',120,.15,[pk(1,10,BAG),None,pk(1,9.5,BAG)]),
 ('afia-corn-oil-1-6',None,'Afia','عافية','Corn oil','زيت ذرة','oils','L',365,.03,[(1.6,215),(1.6,210),(1.6,212)]),
 ('afia-corn-oil-2-2',None,'Afia','عافية','Corn oil','زيت ذرة','oils','L',365,.03,[(2.2,290),None,(2.2,285)]),
 ('afia-sunflower',None,'Afia','عافية','Sunflower oil','زيت عباد الشمس','oils','L',365,.03,[(.7,85),(.7,88),(.7,84)]),
 ('afia-sunflower-1-6',None,'Afia','عافية','Sunflower oil','زيت عباد الشمس','oils','L',365,.03,[(1.6,185),(1.6,180),None]),
]
CARREFOUR_PHOTO.update({'juhayna-milk-half':'12722','juhayna-milk-skim':'12723','juhayna-milk-1-5':'12719','juhayna-milk-200':'71390',
  'almarai-milk-half':'392554','almarai-milk-1-5':'509555','zabado-peach':'70082','zabado-mango':'70080','zabado-berry':'413677',
  'zabado-strawberry-220':'70084','juhayna-rayeb-440':'12755','juhayna-rayeb-220':'12756','indomie-vegetable':'466768','indomie-curry':'32838',
  'indomie-beef':'482074','indomie-jumbo':'361705','chipsy-salt':'488209','chipsy-tomato':'488210','chipsy-cheese-onion':'488207',
  'afia-corn-oil-1-6':'480687','afia-corn-oil-2-2':'544732','afia-sunflower':'644802','afia-sunflower-1-6':'485578'})
# family key -> brand_en, brand_ar, name_en, name_ar, category, default product (its photo is the family photo)
FAMILIES = {
 'juhayna-milk': ('Juhayna','جهينة','Milk','لبن','dairy','juhayna-milk'),
 'almarai-milk': ('Almarai','المراعي','Milk','حليب','dairy','almarai-milk'),
 'zabado': ('Juhayna','جهينة','Zabado drinking yogurt','زبادو زبادي للشرب','dairy','juhayna-zabado'),
 'juhayna-rayeb': ('Juhayna','جهينة','Rayeb fermented milk','رايب','dairy','juhayna-rayeb'),
 'indomie': ('Indomie','إندومي','Instant noodles','نودلز سريعة التحضير','staples','indomie-noodles'),
 'chipsy': ('Chipsy','شيبسي','Potato chips','شيبسي بطاطس','snacks','chipsy-salt-vinegar'),
 'afia-oil': ('Afia','عافية','Cooking oil','زيت طعام','oils','afia-corn-oil'),
}
FULL, HALF, SKIM = ('Full cream','كامل الدسم'), ('Half cream','نصف دسم'), ('Skimmed','خالي الدسم')
ML = lambda n: ('%d ml' % n, '%d مل' % n); LT = lambda n: ('%g L' % n, '%g لتر' % n); GR = lambda n: ('%d g' % n, '%d جرام' % n)
# product key -> family, variant (type) or None, size or None
VARIANT = {
 'juhayna-milk': ('juhayna-milk', FULL, LT(1)), 'juhayna-milk-1-5': ('juhayna-milk', FULL, LT(1.5)), 'juhayna-milk-200': ('juhayna-milk', FULL, ML(200)),
 'juhayna-milk-half': ('juhayna-milk', HALF, LT(1)), 'juhayna-milk-skim': ('juhayna-milk', SKIM, LT(1)),
 'almarai-milk': ('almarai-milk', FULL, LT(1)), 'almarai-milk-1-5': ('almarai-milk', FULL, LT(1.5)), 'almarai-milk-half': ('almarai-milk', HALF, LT(1)),
 'juhayna-zabado': ('zabado', ('Strawberry','فراولة'), ML(440)), 'zabado-strawberry-220': ('zabado', ('Strawberry','فراولة'), ML(220)),
 'zabado-peach': ('zabado', ('Peach','خوخ'), ML(440)), 'zabado-mango': ('zabado', ('Mango','مانجو'), ML(440)), 'zabado-berry': ('zabado', ('Mixed berry','توت'), ML(440)),
 'juhayna-rayeb': ('juhayna-rayeb', None, ML(900)), 'juhayna-rayeb-440': ('juhayna-rayeb', None, ML(440)), 'juhayna-rayeb-220': ('juhayna-rayeb', None, ML(220)),
 'indomie-noodles': ('indomie', ('Chicken','فراخ'), ('Regular','عادي')), 'indomie-jumbo': ('indomie', ('Chicken','فراخ'), ('Jumbo','جامبو')),
 'indomie-vegetable': ('indomie', ('Vegetable','خضار'), ('Regular','عادي')), 'indomie-curry': ('indomie', ('Chicken curry','فراخ بالكاري'), ('Regular','عادي')),
 'indomie-beef': ('indomie', ('Beef','لحمة'), ('Regular','عادي')),
 'chipsy-salt-vinegar': ('chipsy', ('Salt & vinegar','خل وملح'), None), 'chipsy-salt': ('chipsy', ('Salt','ملح'), None),
 'chipsy-tomato': ('chipsy', ('Tomato','طماطم'), None), 'chipsy-cheese-onion': ('chipsy', ('Cheese & onion','جبنة وبصل'), None),
 'afia-corn-oil': ('afia-oil', ('Corn','ذرة'), ML(800)), 'afia-corn-oil-1-6': ('afia-oil', ('Corn','ذرة'), LT(1.6)), 'afia-corn-oil-2-2': ('afia-oil', ('Corn','ذرة'), LT(2.2)),
 'afia-sunflower': ('afia-oil', ('Sunflower','عباد الشمس'), ML(700)), 'afia-sunflower-1-6': ('afia-oil', ('Sunflower','عباد الشمس'), LT(1.6)),
}
RATIO = {('child','male'):.6,('child','female'):.55,('teen','male'):1.0,('teen','female'):.85,('adult','male'):1.0,('adult','female'):.8,('older_adult','male'):.85,('older_adult','female'):.7}

def stock_for(key, si):
    h = zlib.crc32((key + str(si)).encode()) % 53
    return 6 + h  # 6..58, deterministic

def label(unit, size):
    return L(size) if unit == 'L' else KG(size) if unit == 'kg' else ('%g' % size, '%g' % size)

def q(s):
    return "'" + str(s).replace("'", "''") + "'" if s is not None else 'null'

ALL = P + P2

def family_rows():
    """one family per product family; products without variants are a family of one (same key)."""
    rows, sort_of, seen = [], {}, set()
    for i, x in enumerate(ALL):
        fam = VARIANT[x[0]][0] if x[0] in VARIANT else x[0]
        if fam in seen: continue
        seen.add(fam)
        if fam in FAMILIES:
            be, ba, ne, na, cat, dflt = FAMILIES[fam]
        else:
            be, ba, ne, na, cat, dflt = x[2], x[3], x[4], x[5], x[6], x[0]
        sort_of[fam] = len(rows) + 1
        rows.append([fam, be, ba, ne, na, cat, 'assets/products/%s.jpg' % dflt, sort_of[fam]])
    return rows, sort_of

def product_rows(sort_of):
    prow, n_in = [], {}
    for x in ALL:
        key, bc, be, ba, ne, na, cat, unit, life, daily, packs = x
        fam, var, size = VARIANT.get(key, (key, None, None))
        n_in[fam] = n_in.get(fam, 0) + 1
        prow.append([key, be, ba, ne, na, cat, unit, life, 'typical label shelf life (estimate)', bc, 'assets/products/%s.jpg' % key,
                     ('https://www.carrefouregypt.com/mafegy/en/p/%s' % CARREFOUR_PHOTO[key]) if key in CARREFOUR_PHOTO else 'https://world.openfoodfacts.org/product/%s' % bc,
                     'Brand packshot via Carrefour Egypt' if key in CARREFOUR_PHOTO else 'CC BY-SA 3.0 (Open Food Facts)',
                     sort_of[fam] * 100 + n_in[fam], fam, var and var[0], var and var[1], size and size[0], size and size[1]])
    return prow

def offer_rows(items):
    sprow = []
    for x in items:
        key, unit, packs = x[0], x[7], x[10]
        for si, pk_ in enumerate(packs):
            if pk_ is None: continue
            size, price = pk_[0], pk_[1]
            le, la = (pk_[2], pk_[3]) if len(pk_) >= 4 else label(unit, size)
            out = len(pk_) == 5 and pk_[4] == 'OUT'
            sprow.append([STORES[si][0], key, size, le, la, price, 0 if out else stock_for(key, si), 'true', PRICE_SRC, PRICE_DATE])
    for r in sprow:  # a store that lists an item but switched it off today
        if r[0] == 'store-b' and r[1] == 'faragello-cocktail': r[7] = 'false'
    return sprow

PCOLS = 'key,brand_en,brand_ar,name_en,name_ar,category,base_unit,shelf_life_days,shelf_life_source,barcode,image_path,image_source,image_license,sort,family_key,variant_en,variant_ar,size_en,size_ar'
FCOLS = 'key,brand_en,brand_ar,name_en,name_ar,category,image_path,sort'
rowsql = lambda rows: ',\n'.join('(' + ','.join(q(v) for v in r) + ')' for r in rows)

def offers_sql(sprow):
    return ('insert into public.store_products (store_id,product_id,pack_size,pack_label_en,pack_label_ar,price_egp,stock_qty,is_available,price_source,price_date)\n' +
            'select s.id, p.id, v.size, v.le, v.la, v.price, v.stock, v.ok, %s, %s::date from (values\n' % (q(PRICE_SRC), q(PRICE_DATE)) +
            ',\n'.join('(%s,%s,%s::numeric,%s,%s,%s::numeric,%s,%s)' % (q(r[0]), q(r[1]), r[2], q(r[3]), q(r[4]), r[5], r[6], r[7]) for r in sprow) +
            ') v(slug,key,size,le,la,price,stock,ok) join public.stores s on s.slug = v.slug join public.products p on p.key = v.key;')

def norms_sql(items):
    return ('insert into public.consumption_norms (product_id,age_group,sex,daily_amount,base_unit,source,version)\n' +
            'select p.id, r.age, r.sex, round(v.daily * r.ratio, 5), p.base_unit, %s, %s from (values\n' % (q(NORM_SRC), q('v0')) +
            ',\n'.join('(%s,%s::numeric)' % (q(x[0]), x[9]) for x in items) +
            ') v(key,daily) join public.products p on p.key = v.key cross join (values\n' +
            ',\n'.join('(%s,%s,%s::numeric)' % (q(a), q(b), r) for (a, b), r in RATIO.items()) + ') r(age,sex,ratio);')

def build():
    seed = os.path.join(ROOT, 'supabase', 'seed'); os.makedirs(seed, exist_ok=True)
    frow, sort_of = family_rows()
    prow = product_rows(sort_of)
    sprow = offer_rows(ALL)
    nrow = [[x[0], age, sex, round(x[9] * r, 5), x[7], NORM_SRC, 'v0'] for x in ALL for (age, sex), r in RATIO.items()]
    def csvw(name, head, rows):
        with open(os.path.join(seed, name), 'w', newline='', encoding='utf-8') as f:
            w = csv.writer(f); w.writerow(head); w.writerows(rows)
    csvw('stores.csv', ['slug','name_en','name_ar','area_en','area_ar','delivery_fee','delivery_min','delivery_max','opens_at','closes_at','login_email'], STORES)
    csvw('product_families.csv', FCOLS.split(','), frow)
    csvw('products.csv', PCOLS.split(','), prow)
    csvw('store_products.csv', ['store_slug','product_key','pack_size','pack_label_en','pack_label_ar','price_egp','stock_qty','is_available','price_source','price_date'], sprow)
    csvw('consumption_norms.csv', ['product_key','age_group','sex','daily_amount','base_unit','source','version'], nrow)

    s = ['-- generated by scripts/build_seed.py; prices are simulated demo estimates, norms are v0 estimates', 'begin;',
         'truncate public.consumption_norms, public.store_products, private.seed_store_products restart identity cascade;',
         'delete from public.products where true; delete from public.product_families where true; delete from public.stores where true;',
         'alter table public.products alter column id restart with 1;', 'alter table public.stores alter column id restart with 1;']
    s.append('insert into public.stores (slug,name_en,name_ar,area_en,area_ar,delivery_fee,delivery_min,delivery_max,opens_at,closes_at,login_email) values\n' + rowsql(STORES) + ';')
    s.append('insert into public.product_families (%s) values\n' % FCOLS + rowsql(frow) + ';')
    s.append('insert into public.products (%s) values\n' % PCOLS + rowsql(prow) + ';')
    s.append(offers_sql(sprow))
    s.append('insert into private.seed_store_products select * from public.store_products;')
    s.append(norms_sql(ALL))
    s.append('commit;')
    open(os.path.join(ROOT, 'supabase', 'seed.sql'), 'w', encoding='utf-8').write('\n'.join(s) + '\n')

    # delta for a database that already has the first 30 products (applied once on 2026-12-05)
    new_keys = {x[0] for x in P2}
    d = ['-- generated by scripts/build_seed.py: adds families + variants to a database seeded before 2026-12-05', 'begin;']
    d.append('insert into public.product_families (%s) values\n' % FCOLS + rowsql(frow) + '\non conflict (key) do update set name_en = excluded.name_en, name_ar = excluded.name_ar, image_path = excluded.image_path, sort = excluded.sort;')
    d.append('update public.products p set sort = v.sort, family_key = v.fam, variant_en = v.ve, variant_ar = v.va, size_en = v.se, size_ar = v.sa from (values\n' +
             ',\n'.join('(%s,%s,%s,%s,%s,%s,%s)' % (q(r[0]), r[13], q(r[14]), q(r[15]), q(r[16]), q(r[17]), q(r[18])) for r in prow if r[0] not in new_keys) +
             ') v(key,sort,fam,ve,va,se,sa) where p.key = v.key;')
    d.append('insert into public.products (%s) values\n' % PCOLS + rowsql([r for r in prow if r[0] in new_keys]) + ';')
    d.append(offers_sql(offer_rows(P2)))
    d.append('insert into private.seed_store_products select sp.* from public.store_products sp where not exists (select 1 from private.seed_store_products x where x.id = sp.id);')
    d.append(norms_sql(P2))
    d.append('commit;')
    open(os.path.join(ROOT, 'supabase', 'seed_variants_delta.sql'), 'w', encoding='utf-8').write('\n'.join(d) + '\n')
    print('stores', len(STORES), 'families', len(frow), 'products', len(prow), 'offers', len(sprow), 'norms', len(nrow))

def images(src_dir):
    from PIL import Image, ImageOps
    out = os.path.join(ROOT, 'assets', 'products'); os.makedirs(out, exist_ok=True)
    for p in P:  # the first 30 (Open Food Facts originals); newer photos are processed separately
        key, bc = p[0], p[1]
        im = ImageOps.exif_transpose(Image.open(os.path.join(src_dir, bc + '.jpg'))).convert('RGB')
        im.thumbnail((760, 760), Image.LANCZOS)
        c = Image.new('RGB', (800, 800), (255, 255, 255)); c.paste(im, ((800 - im.width) // 2, (800 - im.height) // 2))
        for qv in (82, 74, 66, 58):
            path = os.path.join(out, key + '.jpg'); c.save(path, 'JPEG', quality=qv, optimize=True, progressive=True)
            if os.path.getsize(path) < 150_000: break
    print('images ok')

if __name__ == '__main__':
    build()
    if '--images' in sys.argv: images(sys.argv[sys.argv.index('--images') + 1])
