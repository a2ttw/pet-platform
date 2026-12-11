"""Рисует фактическую ER-диаграмму по docs/schema.json (данные из pg_catalog)."""
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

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
    "session": "Сессия", "token": "Токен", "notification": "Уведомление",
    "useraction": "Действие", "audit": "Журнал", "species": "Вид", "breed": "Порода",
    "doctype": "Тип документа", "pet": "Питомец", "verification": "Верификация",
    "file": "Файл", "photos": "Фотографии", "vetdoc": "Ветдокумент",
    "listing": "Анкета", "comment": "Комментарий", "dialog": "Диалог",
    "participant": "Участник", "message": "Сообщение", "complaint": "Жалоба",
}

by_name = {t["name"]: t for t in DATA["tables"]}
fk_columns = {}
for fk in DATA["foreignKeys"]:
    fk_columns.setdefault(fk["source_table"], set()).add(fk["source_column"])

BOX_W, GAP_X, GAP_Y = 5.4, 1.1, 0.45
pos = {}
heights = []
for col_idx, group in enumerate(GROUPS):
    y = 0.0
    for name in group:
        table = by_name[name]
        h = 0.42 + 0.185 * len(table["columns"])
        pos[name] = (col_idx * (BOX_W + GAP_X), y, h)
        y += h + GAP_Y
    heights.append(y)
max_h = max(heights)

fig_w = 3 * BOX_W + 2 * GAP_X + 1.0
fig_h = max_h + 1.6
fig, ax = plt.subplots(figsize=(fig_w, fig_h))
ax.set_xlim(-0.4, 3 * BOX_W + 2 * GAP_X + 0.4)
ax.set_ylim(-0.4, max_h + 1.2)
ax.axis("off")

for name, (x, y, h) in pos.items():
    ax.add_patch(FancyBboxPatch(
        (x, y), BOX_W, h,
        boxstyle="round,pad=0.02,rounding_size=0.12",
        linewidth=1.0, edgecolor="#274c3a", facecolor="#f7fbf8", zorder=2,
    ))
    ax.text(x + 0.14, y + h - 0.26, f"{name} — {TITLES.get(name, name)}",
            fontsize=10, fontweight="bold", color="#163b2a", va="center", zorder=3)

    lines = []
    for c in by_name[name]["columns"]:
        marks = []
        if c["is_pk"]:
            marks.append("PK")
        if c["column_name"] in fk_columns.get(name, set()):
            marks.append("FK")
        if c["is_unique"] and "PK" not in marks:
            marks.append("UQ")
        dtype = c["data_type"].replace("character varying", "varchar").replace("timestamp with time zone", "timestamptz")
        if len(dtype) > 20:
            dtype = dtype[:19] + "…"
        prefix = "/".join(marks) if marks else " "
        lines.append(f"{prefix:<7} {c['column_name']:<20} {dtype}")
        if len(lines) == 24 and len(by_name[name]["columns"]) > 24:
            lines.append("…")
            break
    ax.text(x + 0.16, y + h - 0.55, "\n".join(lines), fontsize=6.6,
            family="DejaVu Sans Mono", color="#243b31", va="top", linespacing=1.25, zorder=3)

for fk in DATA["foreignKeys"]:
    if fk["source_table"] not in pos or fk["target_table"] not in pos:
        continue
    sx, sy, sh = pos[fk["source_table"]]
    tx, ty, th = pos[fk["target_table"]]
    ax.annotate(
        "", xy=(tx + BOX_W / 2, ty + th / 2), xytext=(sx + BOX_W / 2, sy + sh / 2),
        arrowprops=dict(arrowstyle="-", color="#82968c", lw=0.55, alpha=0.55,
                        connectionstyle="arc3,rad=0.08"),
        zorder=1,
    )

ax.text(
    0.0, max_h + 0.85,
    f"Фактическая ER-диаграмма БД «Питомец» · PostgreSQL · {DATA['tableCount']} таблиц · "
    f"{len(DATA['foreignKeys'])} FK-связей · сгенерировано из pg_catalog",
    fontsize=13, fontweight="bold", color="#163b2a",
)
ax.text(0.0, max_h + 0.55, "PK — первичный ключ · FK — внешний ключ · UQ — уникальный индекс",
        fontsize=9, color="#5b6b63")

out_png = ROOT / "docs" / "ER_actual.png"
out_svg = ROOT / "docs" / "ER_actual.svg"
fig.savefig(out_png, dpi=160, bbox_inches="tight", facecolor="white")
fig.savefig(out_svg, bbox_inches="tight", facecolor="white")
print(f"Saved {out_png} and {out_svg}")
