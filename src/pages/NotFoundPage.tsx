import { Link } from 'react-router-dom';
import { ArrowLeft, Feather } from 'lucide-react';
import { Brand } from '../components/Brand';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function NotFoundPage() {
  useDocumentTitle('Sayfa bulunamadı — Kitaplık');

  return (
    <div className="not-found">
      <header className="not-found__header container">
        <Brand />
      </header>
      <main className="not-found__main container">
        <p className="eyebrow">404 · Kayıp sayfa</p>
        <h1>
          Bu sayfa rafımızda <em>yok.</em>
        </h1>
        <p>
          Belki kitap kaldırılmış, belki de adres yanlış yazılmış. Kütüphanene
          dönüp raflara bir göz at.
        </p>
        <div className="not-found__actions">
          <Link to="/" className="btn btn--primary">
            <ArrowLeft size={16} aria-hidden="true" />
            Kitaplığa dön
          </Link>
          <Link to="/write" className="btn btn--soft">
            <Feather size={16} aria-hidden="true" />
            Yeni kitap yaz
          </Link>
        </div>
      </main>
    </div>
  );
}
