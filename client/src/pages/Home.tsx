import { Catalog } from './Catalog';

export function Home() {
  return (
    <>
      <section className="hero hero-small">
        <h1>Сведения о питомце — в одном месте</h1>
        <p>Карточки с фотографиями, ветеринарными документами и прозрачными статусами достоверности. Найдите питомца в открытом каталоге.</p>
      </section>
      <Catalog compact />
    </>
  );
}
