/** 표의 학생 칸: 첫 글자 원 + 이름 / 학년·반·번호 */
export function PersonCell({ name, sub }: { name: string; sub: string }) {
  return (
    <div className="person">
      <i aria-hidden="true">{name.slice(0, 1)}</i>
      <div>
        <b>{name}</b>
        <small>{sub}</small>
      </div>
    </div>
  )
}
