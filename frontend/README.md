# Inventory Annotation Frontend

Video oyunu envanter ekran görüntülerini sınırlayıcı kutularla etiketlemek için geliştirilen web arayüzü. Proje, OpenAPI sözleşmesini tek veri erişim katmanında toplar; backend hazır olana kadar aynı ekranlar mock verilerle çalışır.

## Başlangıç

Node.js 22+ kullanın.

```bash
npm install
npm run dev
```

Uygulama varsayılan olarak mock veriyle açılır. Backend hazır olduğunda `.env.local` oluşturun:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCKS=false
```

## Yapı

- `app/components`: ürün ekranları ve tekrar kullanılabilir arayüz parçaları
- `app/lib/api-client.ts`: OpenAPI uçlarına karşı tipli istemci
- `app/lib/types.ts`: frontend alan modelleri
- `app/lib/mock-data.ts`: backend bağımsız geliştirme verileri
- `app/projects/[projectId]/annotate`: sınırlayıcı kutu çalışma alanı
- `app/projects/[projectId]/settings`: sınıf ve özellik yönetimi
- `docs`: ürün raporu ve API sözleşmesi

## Branch akışı

Frontend çalışmaları `frontend` branch'inde tutulur. Küçük, açıklayıcı commit'ler oluşturun ve backend entegrasyonunda OpenAPI sözleşmesini kaynak kabul edin.
