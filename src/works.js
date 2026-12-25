export const printSource=file=>'./assets/'+file;
export const backupPreview=work=>work.preview.replace(/\.avif$/,'.webp');
export function setPreview(img,work){
  img.onerror=()=>{
    img.onerror=null;
    img.src=printSource(backupPreview(work));
  };
  img.src=printSource(work.preview);
}
export const works = [
  {movie:'Один дома', artist:'Дарья Кирюшкина', preview:'home.avif', detail:'home-detail.avif'},
  {movie:'Иван Васильевич меняет профессию', artist:'Юлия Лихачева', preview:'gates.avif', detail:'gates-detail.avif'},
  {movie:'Отпуск по обмену', artist:'Мария Королева', preview:'holiday.avif', detail:'holiday-detail.avif'},
  {movie:'Однажды в Токио', artist:'Глеб Потрясаев', preview:'tokyo.avif', detail:'tokyo-detail.avif'},
  {movie:'Иван Васильевич меняет профессию', artist:'Анна Колесникова', preview:'tsar.avif', detail:'tsar-detail.avif'},
  {movie:'Мимино', artist:'Амина Хаметова-Зен', preview:'mimino.avif', detail:'mimino-detail.avif'},
  {movie:'Холодное сердце', artist:'Алина Лебедева', preview:'frost.avif', detail:'frost-detail.avif'},
  {movie:'Семьянин', artist:'Михаил Гриневич', preview:'family.avif', detail:'family-detail.avif'},
  {movie:'Чарли и шоколадная фабрика', artist:'Дана Ашхотова', preview:'charlie.avif', detail:'charlie-detail.avif'},
  {movie:'Тачки', artist:'Светлана Борисова', preview:'cars.avif', detail:'cars-detail.avif'}
];
