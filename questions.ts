import type { Prompt, Feedback } from "./shared.ts";
export type Card = Prompt & Feedback & { accepted?: string[] };
const bool: Pick<Prompt, "kind" | "options"> = {
  kind: "boolean",
  options: ["Đúng", "Sai"],
};
export const pack: Card[][] = [
  [
    {
      kind: "choice",
      text: "Dụng cụ nào dùng để đo lực?",
      options: ["Nhiệt kế", "Lực kế", "Ampe kế", "Đồng hồ"],
      answer: "Lực kế",
      explanation:
        "Độ biến dạng của lò xo trong lực kế cho biết độ lớn của lực.",
      focus: "Đơn vị đo lực là niutơn (N).",
    },
    {
      ...bool,
      text: "Một xe đi được 120 m trong 20 s có tốc độ trung bình 6 m/s.",
      answer: "Đúng",
      explanation: "120 : 20 = 6 m/s.",
      focus: "Tốc độ trung bình bằng tổng quãng đường chia cho tổng thời gian.",
    },
    {
      kind: "short",
      text: "Viết kí hiệu đơn vị đo cường độ dòng điện trong hệ SI.",
      answer: "A",
      explanation: "Ampe có kí hiệu là A.",
      focus: "Ampe kế dùng để đo cường độ dòng điện.",
    },
    {
      kind: "number",
      text: "Hai lực cùng phương tác dụng lên xe như hình. Hợp lực có độ lớn bao nhiêu N? Chỉ nhập số.",
      image: "/forces.svg",
      alt: "Một lực 12 N hướng sang phải và một lực 5 N hướng sang trái.",
      answer: "7",
      explanation: "Hai lực ngược chiều nên độ lớn hợp lực bằng 12 − 5 = 7 N.",
      focus: "Hợp lực hướng theo lực lớn hơn.",
    },
    {
      kind: "essay",
      text: "Vì sao cùng một con dao, sau khi mài sắc lại dễ cắt hơn nếu giữ nguyên lực ấn?",
      answer: "Lưỡi sắc có diện tích tiếp xúc nhỏ hơn nên tạo áp suất lớn hơn.",
      explanation:
        "Khi lực không đổi, diện tích tiếp xúc giảm khiến áp suất tăng, giúp cắt dễ hơn.",
      focus: "Áp suất p = F/S.",
    },
    {
      kind: "choice",
      text: "Muốn giảm áp suất lên nền khi lực ép không đổi, ta làm gì?",
      options: [
        "Giảm diện tích tiếp xúc",
        "Tăng diện tích tiếp xúc",
        "Giữ nguyên diện tích",
        "Đổi màu bề mặt",
      ],
      answer: "Tăng diện tích tiếp xúc",
      explanation: "Lực được phân bố trên diện tích lớn hơn.",
      focus: "Cùng lực ép, diện tích lớn hơn cho áp suất nhỏ hơn.",
    },
  ],
  [
    {
      kind: "choice",
      text: "Chất nào sau đây là hợp chất?",
      options: ["O₂", "Fe", "H₂O", "N₂"],
      answer: "H₂O",
      explanation: "Nước chứa hai nguyên tố là hydrogen và oxygen.",
      focus: "Hợp chất được tạo từ hai hay nhiều nguyên tố hóa học.",
    },
    {
      ...bool,
      text: "Trong phản ứng hóa học thông thường, nguyên tử của một nguyên tố có thể biến thành nguyên tử của nguyên tố khác.",
      answer: "Sai",
      explanation: "Các nguyên tử được sắp xếp lại khi liên kết thay đổi.",
      focus: "Số nguyên tử mỗi nguyên tố được bảo toàn.",
    },
    {
      kind: "short",
      text: "Viết kí hiệu hóa học của nguyên tố natri (sodium). Chú ý chữ hoa và chữ thường.",
      answer: "Na",
      explanation: "Kí hiệu của sodium là Na.",
      focus:
        "Kí hiệu nguyên tố có chữ đầu viết hoa, chữ thứ hai nếu có viết thường.",
    },
    {
      kind: "number",
      text: "Hòa tan 12 g muối vào 68 g nước. Nồng độ phần trăm của dung dịch là bao nhiêu? Chỉ nhập số.",
      answer: "15",
      explanation:
        "Khối lượng dung dịch là 80 g. Nồng độ bằng 12/80 × 100% = 15%.",
      focus:
        "Lấy khối lượng chất tan chia cho khối lượng dung dịch rồi nhân 100%.",
    },
    {
      kind: "essay",
      text: "Viên sủi tan trong nước ở cốc mở. Vì sao tổng khối lượng cốc và các chất trên cân có thể giảm dù khối lượng được bảo toàn?",
      answer: "Khí sinh ra thoát khỏi cốc nên cân không còn cân phần khí đó.",
      explanation:
        "Nếu tính cả khí đã thoát, tổng khối lượng của hệ vẫn được bảo toàn.",
      focus: "Cần xác định đầy đủ các chất trước và sau phản ứng.",
    },
    {
      kind: "choice",
      text: "Phân tử CO₂ có tổng cộng bao nhiêu nguyên tử?",
      options: ["1", "2", "3", "4"],
      answer: "3",
      explanation: "Có 1 nguyên tử carbon và 2 nguyên tử oxygen.",
      focus: "Chỉ số dưới cho biết số nguyên tử của nguyên tố tương ứng.",
    },
  ],
  [
    {
      kind: "choice",
      text: "Ở tế bào lá cây, quang hợp chủ yếu xảy ra trong bào quan nào?",
      options: ["Nhân", "Lục lạp", "Không bào", "Ti thể"],
      answer: "Lục lạp",
      explanation: "Lục lạp chứa diệp lục hấp thụ ánh sáng.",
      focus: "Quang hợp chuyển năng lượng ánh sáng thành năng lượng hóa học.",
    },
    {
      ...bool,
      text: "Thực vật chỉ hô hấp vào ban đêm.",
      answer: "Sai",
      explanation: "Tế bào sống cần năng lượng cả ngày lẫn đêm.",
      focus: "Hô hấp tế bào diễn ra cả khi có ánh sáng và khi tối.",
    },
    {
      kind: "short",
      text: "Cấu trúc trên biểu bì lá có thể đóng mở để điều tiết trao đổi khí gọi là gì?",
      answer: "Khí khổng",
      accepted: ["khí khổng", "lỗ khí"],
      explanation: "Tế bào bảo vệ điều chỉnh độ mở của khí khổng.",
      focus: "Khí khổng tham gia trao đổi khí và thoát hơi nước.",
    },
    {
      kind: "number",
      text: "Bắt đầu với 3 tế bào. Mỗi tế bào phân chia thành hai sau mỗi đợt. Sau 4 đợt liên tiếp, không tế bào nào chết, có bao nhiêu tế bào?",
      answer: "48",
      explanation: "Số tế bào lần lượt là 3 → 6 → 12 → 24 → 48.",
      focus: "Sau n đợt phân đôi đồng loạt, số tế bào tăng gấp 2ⁿ lần.",
    },
    {
      kind: "essay",
      text: "Giải thích vì sao cây trồng trên cạn có thể bị héo khi đất bị ngập nước lâu ngày.",
      answer: "Đất thiếu oxygen làm rễ hô hấp kém và giảm khả năng hút nước.",
      explanation:
        "Nước chiếm chỗ không khí trong đất. Rễ thiếu oxygen, có thể tổn thương nên không cung cấp đủ nước cho lá.",
      focus: "Rễ cây cần oxygen để hô hấp tế bào.",
    },
    {
      kind: "choice",
      text: "Khí nào cây lấy từ không khí để làm nguyên liệu quang hợp?",
      options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"],
      answer: "Carbon dioxide",
      explanation:
        "Cây dùng carbon dioxide và nước để tổng hợp chất hữu cơ nhờ ánh sáng.",
      focus: "Carbon dioxide đi vào lá chủ yếu qua khí khổng.",
    },
  ],
];
