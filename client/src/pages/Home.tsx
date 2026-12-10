import { Card } from '../components/Card';
import { Link } from '../components/Link';

export function Home() {
  return (
    <>
      <section className="hero">
        <h1>Сведения о питомце — в одном месте</h1>
        <p>
          Ведите цифровую карточку животного, храните фотографии и ветеринарные документы,
          отображайте статусы достоверности и находите других владельцев в каталоге.
        </p>
        <Link to="/catalog" className="button">Открыть каталог</Link>
      </section>
      <div className="grid">
        <Card>
          <h3>Карточка питомца</h3>
          <p className="card-meta">Характеристики, фото, документы и статусы проверки.</p>
        </Card>
        <Card>
          <h3>Прозрачные статусы</h3>
          <p className="card-meta">Раздельно: слово владельца, загруженный документ, проверка администратора.</p>
        </Card>
        <Card>
          <h3>Взаимодействие</h3>
          <p className="card-meta">Комментарии, личные сообщения и жалобы с модерацией.</p>
        </Card>
      </div>
    </>
  );
}
