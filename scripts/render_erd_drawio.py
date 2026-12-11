"""Генерирует ER_actual.drawio из docs/schema.json (данные pg_catalog)."""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "docs" / "schema.json").read_text(encoding="utf-8"))

GROUPS = [
    ["role", "user", "region", "blacklist", "session", "token", "notification",
     "useraction", "audit", "species", "breed", "doctype"],
    ["pet", "verification", "file", "photos", "vetdoc"],
    ["listing", "comment", "dialog", "participant", "message", "complaint"],
]
TITLES = {
    "role": "Роль", "user": "Пользователь", "region": "Регион", "blacklist": "Чёрный список",
    "session": "Сессия", "token": "Токен", "notification": "Уведомление", "useraction": "Действие",
    "audit": "Журнал", "species": "Вид", "breed": "Порода", "doctype": "Тип документа",
    "pet": "Питомец", "verification": "Верификация", "file": "Файл", "photos": "Фотографии",
    "vetdoc": "Ветдокумент", "listing": "Анкета", "comment": "Комментарий", "dialog": "Диалог",
    "participant": "Участник", "message": "Сообщение", "complaint": "Жалоба",
}
by_name = {t["name"]: t for t in DATA["tables"]}
fk_columns = {}
for fk in DATA["foreignKeys"]:
    fk_columns.setdefault(fk["source_table"], set()).add(fk["source_column"])

BOX_W, GAP_X, GAP_Y, ROW_H = 300, 120, 30, 17
positions = {}
y_by_col = [40, 40, 40]
for col, group in enumerate(GROUPS):
    x = 40 + col * (BOX_W + GAP_X)
    for name in group:
        cols = by_name[name]["columns"]
        h = 34 + len(cols) * ROW_H
        positions[name] = (x, y_by_col[col], h)
        y_by_col[col] += h + GAP_Y

cells = [
    '<mxCell id="0" />',
    '<mxCell id="1" parent="0" />',
]
title = (f"Фактическая ER-диаграмма БД «Питомец» — PostgreSQL, "
         f"{DATA['tableCount']} таблиц, {len(DATA['foreignKeys'])} FK-колонок")
cells.append(
    f'<mxCell id="title" value="{html.escape(title)}" style="text;html=1;fontSize=16;fontStyle=1;" '
    'parent="1" vertex="1"><mxGeometry x="40" y="10" width="1200" height="30" as="geometry"/></mxCell>'
)

for name, (x, y, h) in positions.items():
    lines = [f"<b>{html.escape(name)} — {html.escape(TITLES.get(name, name))}</b>"]
    for c in by_name[name]["columns"]:
        marks = []
        if c["is_pk"]:
            marks.append("PK")
        if c["column_name"] in fk_columns.get(name, set()):
            marks.append("FK")
        if c["is_unique"] and "PK" not in marks:
            marks.append("UQ")
        prefix = "/".join(marks) if marks else "&#160;"
        dtype = html.escape(c["data_type"])
        lines.append(f"{prefix} {html.escape(c['column_name'])} : {dtype}")
    value = "<br>".join(lines)
    attr = value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    cells.append(
        f'<mxCell id="tbl_{name}" value="{attr}" '
        'style="rounded=1;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacingLeft=8;spacingTop=4;'
        'fontSize=10;fontFamily=Monospace;fillColor=#F7FBF8;strokeColor=#274C3A;" '
        f'parent="1" vertex="1"><mxGeometry x="{x}" y="{y}" width="{BOX_W}" height="{h}" as="geometry"/></mxCell>'
    )

for i, fk in enumerate(DATA["foreignKeys"]):
    src, dst = fk["source_table"], fk["target_table"]
    if src not in positions or dst not in positions:
        continue
    cells.append(
        f'<mxCell id="fk_{i}" value="{html.escape(fk["source_column"])} → {html.escape(fk["target_column"])}" '
        'style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=open;endFill=0;'
        'strokeColor=#82968C;strokeWidth=1;fontSize=8;labelBackgroundColor=#FFFFFF;" '
        f'parent="1" source="tbl_{src}" target="tbl_{dst}" edge="1">'
        '<mxGeometry relative="1" as="geometry"/></mxCell>'
    )

diagram_id = "ER_actual"
xml = (
    '<mxfile host="app.diagrams.net" type="device">'
    f'<diagram id="{diagram_id}" name="ER — фактическая схема PostgreSQL">'
    '<mxGraphModel dx="1600" dy="1200" grid="1" gridSize="10" guides="1" tooltips="1" '
    'connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1654" pageHeight="3000" '
    'math="0" shadow="0"><root>'
    + "".join(cells)
    + '</root></mxGraphModel></diagram></mxfile>'
)

out = ROOT.parent / "документы" / "ER_actual.drawio"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(xml, encoding="utf-8")
print(f"Saved {out}")
