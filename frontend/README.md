# Inventory Annotation Frontend

FastAPI backend ile çalışan video oyunu envanteri etiketleme arayüzü. Frontend, kökteki `annotation-tool-api-v2.yaml` sözleşmesini ve backend’in gerçek piksel tabanlı bounding-box doğrulamasını kaynak kabul eder.

## Yerel geliştirme

Önce backend’i çalıştırın:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app:app --reload --port 8000
```

Ardından ayrı bir terminalde frontend’i başlatın:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

Frontend `http://localhost:3000`, API `http://localhost:8000/api/v1` ve Swagger arayüzü `http://localhost:8000/api/v1/docs` adresinde açılır.

## Ortam değişkenleri

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCKS=false
```

`NEXT_PUBLIC_USE_MOCKS=true` yalnızca bağımsız ürün demosu için kullanılır. Gerçek geliştirmede `false` bırakılmalıdır.

## Entegrasyon davranışı

- Projeler, sınıflar ve özellikler backend’den okunur; oluşturma, güncelleme ve silme işlemleri gerçek API’ye gider.
- Görseller `multipart/form-data` içindeki tekrarlanan `files` alanıyla yüklenir.
- Backend’in döndürdüğü `/uploads/...` adresleri API origin’iyle birleştirilir.
- Bounding-box değerleri görselin gerçek `width` ve `height` değerlerine göre piksel olarak gönderilir.
- Annotation istekleri OpenAPI sözleşmesindeki camelCase `classId` ve `attributeId` alanlarını kullanır.
- Bir sınıf veya özellik etikette kullanılıyorsa backend’in `409` cevabı kullanıcıya gösterilir.
- Dışa aktarma ve eğitim, parametresiz proje endpoint’leri üzerinden başlatılır.

## Kod yapısı

- `app/lib/api-client.ts`: hata ayrıştırma, timeout ve tüm API uçları
- `app/lib/types.ts`: API ile uyumlu alan modelleri
- `app/lib/mock-data.ts`: isteğe bağlı bağımsız demo verileri
- `app/components/Dashboard.tsx`: proje özeti, dışa aktarma ve eğitim
- `app/components/AnnotationWorkspace.tsx`: görsel yükleme, gezinme ve piksel tabanlı etiket CRUD
- `app/components/ProjectSettings.tsx`: sınıf ve özellik CRUD
- `tests`: server-render ve frontend/backend sözleşme kontrolleri

Yeni geliştirmeler ayrı feature branch’lerinde hazırlanır; test ve ekip incelemesinden sonra `main` dalına alınır.
