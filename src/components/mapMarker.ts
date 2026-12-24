export const createMarkerContent = (_name: string, rating?: number, color?: string) => {
  const label = rating ? '★ ' + rating.toFixed(1) : _name;
  
  const div = document.createElement('div');
  div.style.cssText = `
    display: flex;
    flex-direction: column;
    align-items: center;
    cursor: pointer;
    filter: drop-shadow(0 2px 4px rgba(0,0,0,0.2));
  `;
  div.innerHTML = `
    <div style="
      background: linear-gradient(135deg, #f59e0b, #ea580c);
      color: white;
      padding: 5px 10px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 900;
      font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
      white-space: nowrap;
      border: 2px solid white;
      box-shadow: 0 2px 8px rgba(245,158,11,0.3);
      letter-spacing: -0.3px;
    ">
      
    </div>
    <div style="
      width: 0;
      height: 0;
      border-left: 6px solid transparent;
      border-right: 6px solid transparent;
      border-top: 8px solid #ea580c;
      margin-top: -1px;
    "></div>
  `;
  div.firstElementChild!.textContent = label;
  if (color) {
    (div.firstElementChild as HTMLElement).style.background = color;
    (div.lastElementChild as HTMLElement).style.borderTopColor = color;
  }
  return div;
};

