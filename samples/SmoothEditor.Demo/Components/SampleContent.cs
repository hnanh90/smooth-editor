namespace SmoothEditor.Demo.Components;

internal static class SampleContent
{
    public const string Html = """
        <h2>Lên men cà phê tạo hương vị như thế nào?</h2>
        <p>Mẻ B – Anaerobic Natural <span class="se-badge se-badge--success" data-variant="success">Lên men yếm khí</span> <span class="se-badge se-badge--accent" data-variant="accent">Specialty</span></p>
        <aside class="se-callout se-callout--info" data-variant="info"><p><strong>Điểm quan trọng:</strong> phần lớn hoạt động lên men diễn ra trong thịt quả và lớp chất nhầy.</p></aside>
        <h3>Quá trình từ quả đến ly</h3>
        <ol class="se-steps">
          <li class="se-step"><div class="se-step__title">Giai đoạn lên men</div><p>Vi sinh vật chuyển hóa đường thành ethanol, acid hữu cơ và ester.</p></li>
          <li class="se-step"><div class="se-step__title">Giai đoạn làm khô</div><p>Hạt giảm độ ẩm, hoạt động sinh học chậm lại.</p></li>
          <li class="se-step"><div class="se-step__title">Giai đoạn rang</div><p>Tiền chất phản ứng và hình thành hệ thống hợp chất hương mới.</p></li>
        </ol>
        <h3>Hệ vi sinh vật</h3>
        <div class="se-media se-media--left se-media--sm"><figure class="se-media__image"><img src="/images/light.svg" alt="Nấm men dưới kính hiển vi" loading="lazy"></figure><div class="se-media__body"><h4>1. Nấm men (Yeasts)</h4><p>Ví dụ: Saccharomyces, Pichia, Hanseniaspora.</p><ul><li><p>Tiêu thụ đường glucose, fructose.</p></li><li><p>Tạo ethanol, CO₂ và các hợp chất hương.</p></li><li><p>Có thể tạo ester mang hương trái cây như chuối, dứa, táo.</p></li></ul></div></div>
        <div class="se-media se-media--right se-media--sm"><figure class="se-media__image"><img src="/images/dark.svg" alt="Vi khuẩn lactic dưới kính hiển vi" loading="lazy"></figure><div class="se-media__body"><h4>2. Vi khuẩn lactic</h4><p>Tạo acid lactic, góp phần vào độ chua mềm và body.</p></div></div>
        <h3>Nhận biết mẻ lên men</h3>
        <table class="se-table se-table--layout"><tbody><tr>
          <td><div class="se-image-grid se-image-grid--cols-1" data-columns="1"><figure class="se-figure"><img src="/images/light.svg" alt="Hạt cà phê lên men tốt" loading="lazy"></figure></div><p><span class="se-badge se-badge--success" data-variant="success">Lên men tốt</span></p><ul><li><p>Hương trái cây chín, sạch</p></li><li><p>Vị chua sáng, hậu ngọt</p></li><li><p>Không có mùi giấm hay mùi mốc</p></li><li><p>Nhiệt độ ổn định 18–25 °C</p></li></ul></td>
          <td><div class="se-image-grid se-image-grid--cols-1" data-columns="1"><figure class="se-figure"><img src="/images/dark.svg" alt="Hạt cà phê lên men lỗi" loading="lazy"></figure></div><p><span class="se-badge se-badge--danger" data-variant="danger">Lên men lỗi</span></p><ul><li><p>Mùi giấm, mùi rượu nặng</p></li><li><p>Vị đắng gắt, chát</p></li><li><p>Có mùi mốc hoặc mùi hôi</p></li><li><p>Lên men quá lâu, nhiệt độ cao</p></li></ul></td>
        </tr></tbody></table>
        <h3>Mức độ rang</h3>
        <div class="se-image-grid se-image-grid--cols-3" data-columns="3">
          <figure class="se-figure"><img src="/images/light.svg" alt="Hạt cà phê rang light"><figcaption class="se-figure__caption">Light roast</figcaption></figure>
          <figure class="se-figure"><img src="/images/medium.svg" alt="Hạt cà phê rang medium"><figcaption class="se-figure__caption">Medium roast</figcaption></figure>
          <figure class="se-figure"><img src="/images/dark.svg" alt="Hạt cà phê rang dark"><figcaption class="se-figure__caption">Dark roast</figcaption></figure>
        </div>
        <table class="se-table"><tbody>
          <tr><th><p>Đặc điểm</p></th><th><p>Light</p></th><th><p>Medium</p></th><th><p>Dark</p></th></tr>
          <tr><td><p>Hương trái cây</p></td><td><p>Thường rõ</p></td><td><p>Giảm dần</p></td><td><p>Bị lấn át</p></td></tr>
          <tr><td><p>Acid</p></td><td><p>Rõ hơn</p></td><td><p>Cân bằng</p></td><td><p>Giảm</p></td></tr>
          <tr><td><p>Body</p></td><td><p>Nhẹ</p></td><td><p>Trung bình</p></td><td><p>Đậm</p></td></tr>
        </tbody></table>
        <h3>Từ nông trại</h3>
        <div class="se-slider" data-ratio="16/9" data-autoplay="5000"><div class="se-slider__track">
          <figure class="se-slide"><img src="/images/farm.svg" alt="Nông trại cà phê"><figcaption class="se-figure__caption">Nông trại ở Tây Nguyên</figcaption></figure>
          <figure class="se-slide"><img src="/images/medium.svg" alt="Mẻ rang"><figcaption class="se-figure__caption">Rang theo từng mẻ nhỏ</figcaption></figure>
          <figure class="se-slide"><img src="/images/cup.svg" alt="Ly cà phê"><figcaption class="se-figure__caption">Cupping đánh giá</figcaption></figure>
        </div></div>
        <p>Đọc thêm tại <a href="https://example.com">trang kiến thức</a>.</p>
        """;
}
