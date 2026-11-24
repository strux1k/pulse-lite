/** Загрузка: скелетоны в форме будущих блоков Обзора, без крутилок */
export default function Loading() {
  const tile = (h: number, r = 22) => <div className="sk" style={{ height: h, borderRadius: r }} />
  return (
    <div aria-busy="true" aria-label="Загружаем цифры" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,440px) minmax(0,1fr)', gap: 20 }} className="k-loading">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {tile(286, 30)}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[0, 1, 2, 3, 4].map(i => <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><div className="sk" style={{ height: 12, width: '40%', borderRadius: 6 }} /><div className="sk" style={{ height: 12, borderRadius: 99 }} /></div>)}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>{[0, 1, 2, 3].map(i => <div key={i}>{tile(128)}</div>)}</div>
        <div className="card">{tile(200, 18)}</div>
      </div>
      <style>{`@media (max-width:640px){.k-loading{grid-template-columns:minmax(0,1fr)!important}}`}</style>
    </div>
  )
}
