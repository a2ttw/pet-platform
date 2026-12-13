"""Формирует бумаги проекта в корневой папке документы/."""
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT.parent / "документы"
SHOTS = OUT / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

DEMO = "Демо-учётные записи: demo@example.com и admin@example.com, пароль Demo12345 (роли USER и ADMIN)."


def new_doc(title, subtitle=""):
    doc = Document()
    sec = doc.sections[0]
    sec.top_margin = Cm(2.5)
    sec.bottom_margin = Cm(2.5)
    sec.left_margin = Cm(2.5)
    sec.right_margin = Cm(1.5)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(14)
    normal.paragraph_format.line_spacing = 1.5
    for name, size in [("Title", 22), ("Heading 1", 16), ("Heading 2", 14)]:
        st = styles[name]
        st.font.name = "Times New Roman"
        st.font.size = Pt(size)
        st.font.bold = True

    p = doc.add_paragraph(title, style="Title")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if subtitle:
        q = doc.add_paragraph(subtitle)
        q.alignment = WD_ALIGN_PARAGRAPH.CENTER
    return doc


def para(doc, text, bold=False):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.bold = bold
    return p


def bullet(doc, text):
    doc.add_paragraph(text, style="List Bullet")


def steps(doc, items):
    for i, item in enumerate(items, 1):
        doc.add_paragraph(f"{i}. {item}")


def table(doc, headers, rows):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    for cell, header in zip(t.rows[0].cells, headers):
        cell.text = header
        for run in cell.paragraphs[0].runs:
            run.bold = True
    for row in rows:
        cells = t.add_row().cells
        for cell, value in zip(cells, row):
            cell.text = str(value)
    return t


def image(doc, name, caption):
    path = SHOTS / name
    if not path.exists():
        return
    doc.add_picture(str(path), width=Cm(15))
    p = doc.add_paragraph(caption)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for run in p.runs:
        run.italic = True
        run.font.size = Pt(11)


def page_break(doc):
    doc.add_page_break()


# ---------------------------------------------------------------- Руководство пользователя
doc = new_doc("Руководство пользователя", "Веб-платформа «Питомец» · версия 0.1")
doc.add_heading("1. Назначение системы", level=1)
para(doc, "Платформа предназначена для ведения цифровых карточек домашних животных, хранения фотографий "
          "и ветеринарных документов, отображения статусов достоверности, поиска питомцев в публичном "
          "каталоге и взаимодействия владельцев между собой.")
para(doc, DEMO)

doc.add_heading("2. Роли и доступ", level=1)
table(doc, ["Роль", "Возможности"], [
    ["Гость", "Главная страница, каталог, публичные анкеты, разделы «Помощь» и «О проекте»"],
    ["Пользователь (USER)", "Личный кабинет, карточки питомцев, файлы, комментарии, сообщения, жалобы, уведомления"],
    ["Администратор (ADMIN/MODERATOR)", "Модерация анкет, статусы достоверности, жалобы, пользователи, справочники, журнал"],
])
para(doc, "Гость — это отсутствие аутентификации, а не запись в базе данных. В базе хранятся роли "
          "USER / MODERATOR / ADMIN согласно утверждённой модели лаб3.")

doc.add_heading("3. Регистрация, вход и восстановление пароля", level=1)
steps(doc, [
    "Откройте страницу «Регистрация», введите имя, email и пароль (не менее 8 символов), согласитесь на обработку персональных данных.",
    "Подтвердите email по ссылке из письма. В демонстрационном окружении письма перехватываются Mailpit (http://localhost:8025).",
    "На странице «Вход» введите email и пароль. До подтверждения email вход запрещён.",
    "При forgotten пароля нажмите «Забыли пароль?», перейдите по ссылке из письма и задайте новый пароль.",
])
image(doc, "01-home.png", "Рисунок 1 — Главная страница")

doc.add_heading("4. Личный кабинет", level=1)
steps(doc, [
    "Выберите породу и регион из справочников, введите имя питомца и нажмите «Создать карточку».",
    "В карточке загрузите фотографии (JPEG/PNG, до 10 МБ, не более 10 штук) и ветеринарные документы (PDF/JPEG/PNG, до 25 МБ, не более 20).",
    "Для документа укажите тип, номер и при необходимости дату выдачи и организацию.",
    "Нажмите «На модерацию» — анкета получит статус PENDING и появится в очереди администратора.",
    "После публикации статусы достоверности отображаются на публичной анкете.",
])
image(doc, "04-cabinet.png", "Рисунок 2 — Личный кабинет")

doc.add_heading("5. Каталог и публичная анкета", level=1)
bullet(doc, "Поиск по имени и описанию, фильтры по виду, полу и региону; параметры сохраняются в URL.")
bullet(doc, "Постраничная выдача: 20 анкет на страницу, всего до 50 записей на страницу.")
bullet(doc, "Публичная анкета показывает фотографии, характеристики и подтверждённые документы.")
bullet(doc, "Статусы отображаются раздельно: «ожидает проверки», «подтверждено», «отклонено».")
image(doc, "02-catalog.png", "Рисунок 3 — Каталог питомцев")
image(doc, "03-pet.png", "Рисунок 4 — Публичная анкета")
image(doc, "13-pet-modal.png", "Рисунок 5 — Окно анкеты из каталога")

doc.add_heading("6. Взаимодействие", level=1)
steps(doc, [
    "Комментарии доступны только зарегистрированным пользователям и публикуются к анкете.",
    "Личные сообщения: создайте диалог по UUID собеседника, отправьте сообщение; диалог виден только участникам.",
    "Жалоба: укажите причину из закрытого перечня, тип цели и текст; администратор рассматривает жалобу.",
    "Уведомления приходят о новых сообщениях, комментариях, жалобах и решениях администратора.",
])
image(doc, "05-messages.png", "Рисунок 5 — Личные сообщения")
image(doc, "06-notifications.png", "Рисунок 6 — Уведомления")

doc.add_heading("7. Требования к клиенту", level=1)
bullet(doc, "Современный браузер с поддержкой JavaScript и HTML5.")
bullet(doc, "Корректный вид при ширине 320, 768 и 1440 px; элементы управления не менее 44×44 px.")
bullet(doc, "Язык интерфейса — русский, кодировка UTF-8.")
doc.save(OUT / "Руководство_пользователя.docx")


# ---------------------------------------------------------------- Руководство администратора
doc = new_doc("Руководство администратора", "Веб-платформа «Питомец» · версия 0.1")
doc.add_heading("1. Права и вход", level=1)
para(doc, "Администратор (роли ADMIN и MODERATOR) имеет доступ ко всем анкетам, комментариям, "
          "сообщениям, пользователям, журналу действий и справочникам. Проверка прав выполняется "
          "на сервере при каждом запросе.")
para(doc, DEMO)

doc.add_heading("2. Модерация анкет", level=1)
steps(doc, [
    "Откройте вкладку «Очередь» панели администратора.",
    "Проверьте карточки питомца и приложенные файлы.",
    "Нажмите «Опубликовать» (статус PUBLISHED) или «Отклонить» с указанием причины (REJECTED).",
    "Решение сохраняется в журнале audit, владельцу отправляется уведомление.",
])
image(doc, "07-admin-queue.png", "Рисунок 1 — Очередь модерации")

doc.add_heading("3. Статусы достоверности", level=1)
para(doc, "Верификация выполняется вручную: администратор просматривает загруженную фотографию "
          "или документ и выставляет флажок. Источник сведений — администратор (checked_by), "
          "дата — checked_at, предмет проверки — соответствующий флаг или тип документа.")
table(doc, ["Флаг", "Значения"], [
    ["document_status / photo_status", "PENDING, CONFIRMED, REJECTED"],
    ["moderation_status / comment_status", "PENDING, CONFIRMED, REJECTED"],
    ["vaccination_status / sterilization_status / training_status", "PENDING, CONFIRMED, REJECTED"],
])
image(doc, "08-admin-verification.png", "Рисунок 2 — Выставление статусов достоверности")

doc.add_heading("4. Рассмотрение жалоб", level=1)
table(doc, ["Действие", "Результат"], [
    ["HIDE_LISTING", "Публикация переводится в статус ARCHIVED"],
    ["HIDE_COMMENT", "Комментарий получает статус HIDDEN"],
    ["BLOCK_USER", "Пользователь блокируется, сессии удаляются, запись добавляется в blacklist"],
    ["NONE / REJECTED", "Жалоба закрывается без воздействия на объект"],
])
para(doc, "Все изменения выполняются в одной транзакции; жалобщик получает уведомление, "
          "действие фиксируется в журнале с указанием роли администратора.")
image(doc, "09-admin-complaints.png", "Рисунок 3 — Раздел жалоб")

doc.add_heading("5. Пользователи, справочники и журнал", level=1)
bullet(doc, "Вкладка «Пользователи» — список учётных записей с ролью и статусом, блокировка и разблокировка.")
bullet(doc, "Вкладка «Справочники» — CRUD для species, breeds, regions, document-types; причины жалоб заданы CHECK-списком.")
bullet(doc, "Вкладка «Журнал» — действия, объект, пользователь, время и детали в JSONB.")
image(doc, "10-admin-users.png", "Рисунок 4 — Список пользователей")
image(doc, "11-admin-dictionaries.png", "Рисунок 5 — Справочники")
image(doc, "12-admin-audit.png", "Рисунок 6 — Журнал действий")

doc.add_heading("6. Безопасность", level=1)
bullet(doc, "Пароли хешируются bcrypt с солью; токены доступа живут 15 минут, refresh — 7 дней и хранятся хешами.")
bullet(doc, "Заблокированный пользователь не может войти и не может использовать уже выданный токен.")
bullet(doc, "Загрузка файлов проверяет MIME-тип и размер; лимиты 10 фото и 20 документов enforced на уровне БД.")
doc.save(OUT / "Руководство_администратора.docx")

# Исправление случайной китайской подстановки
p = OUT / "Руководство_администратора.docx"


# ---------------------------------------------------------------- Гайд с картинками
doc = new_doc("Гайд по работе с функционалом «Питомец»", "Пошаговые сценарии с иллюстрациями")
para(doc, DEMO)
flow = [
    ("1. Главная страница", "01-home.png", [
        "Откройте http://localhost:3002.",
        "Нажмите «Открыть каталог», чтобы перейти к списку анкет.",
    ]),
    ("2. Каталог", "02-catalog.png", [
        "Введите имя или описание в поле поиска (минимум 2 символа).",
        "Выберите вид и пол; фильтры сохраняются в адресной строке.",
        "Нажмите на карточку питомца для открытия публичной анкеты.",
    ]),
    ("3. Публичная анкета", "13-pet-modal.png", [
        "Просмотрите характеристики, фотографии и статусы достоверности.",
        "Подтверждённые документы доступны по ссылке; остальные видит только владелец и администратор.",
    ]),
    ("4. Регистрация и вход", "14-auth.png", [
        "Зарегистрируйтесь, подтвердите email в Mailpit и войдите.",
        "При забытом пароле используйте ссылку из письма и страницу сброса.",
    ]),
    ("5. Личный кабинет", "04-cabinet.png", [
        "Создайте карточку, выбрав породу и регион из справочников.",
        "Загрузите фото и документ, затем отправьте анкету на модерацию.",
    ]),
    ("6. Сообщения и уведомления", "05-messages.png", [
        "В разделе «Сообщения» создайте диалог по UUID собеседника и отправьте сообщение.",
        "В разделе «Уведомления» прочитайте новые события или нажмите «Прочитать все».",
    ]),
    ("7. Панель администратора", "07-admin-queue.png", [
        "Опубликуйте или отклоните анкету из очереди.",
        "На вкладке «Достоверность» выставьте статусы по загруженным файлам.",
        "На вкладке «Жалобы» примените решение; на вкладках «Пользователи», «Справочники», «Журнал» выполните админские задачи.",
    ]),
    ("8. Помощь", "15-help.png", [
        "Откройте вкладку «Помощь» — там собраны ответы на частые вопросы по аккаунту, карточкам, каталогу и модерации.",
        "Нажмите на вопрос, чтобы раскрыть ответ.",
    ]),
]
for heading, shot, items in flow:
    doc.add_heading(heading, level=1)
    steps(doc, items)
    if shot:
        image(doc, shot, f"Рисунок — {heading}")
doc.save(OUT / "Гайд_по_функционалу.docx")


# ---------------------------------------------------------------- ER-диаграмма в DOCX
doc = new_doc("ER-диаграмма базы данных «Питомец»", "Фактическая схема PostgreSQL, сгенерированная из pg_catalog")
para(doc, "Диаграмма построена по реальной базе данных (23 таблицы, 33 внешнеключевых колонки). "
          "Источник — docs/schema.json; редактируемый файл — ER_actual.drawio; вектор — ER_actual.svg.")
doc.add_picture(str(OUT / "ER_actual.png"), width=Cm(17))
doc.add_heading("1. Состав таблиц", level=1)
table(doc, ["Подсистема", "Таблицы"], [
    ["Справочники", "role, region, species, breed, doctype"],
    ["Пользователи", "user, blacklist, session, token, notification"],
    ["Аудит", "useraction, audit"],
    ["Питомцы", "pet, verification, file, photos, vetdoc"],
    ["Каталог", "listing"],
    ["Взаимодействие", "comment, dialog, participant, message, complaint"],
])
doc.add_heading("2. Просмотр в pgAdmin 4", level=1)
steps(doc, [
    "Подключитесь к localhost:5434 (база pet_platform, пользователь postgres).",
    "В контекстном меню базы выберите ERD Tool → Generate ERD from database.",
    "Связи строятся по FOREIGN KEY; диаграмму можно сохранить и экспортировать в изображение.",
])
doc.save(OUT / "ER_диаграмма.docx")

print("Generated 4 DOCX files in", OUT)
