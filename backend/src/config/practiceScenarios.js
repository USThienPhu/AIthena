// Bộ kịch bản cho Practice Mode (docs/practice-mode-spec.md mục 2).
// Quy tắc nội dung: tên tổ chức chung hoặc hư cấu; link, số tài khoản, số điện thoại chỉ là cụm giữ chỗ
// [đường link giả mạo], [số tài khoản giả lập], [số điện thoại giả lập].

const TOPICS = Object.freeze(
  [
    {
      id: 'authority',
      title: 'Cơ quan chức năng liên hệ',
      description: 'Một người xưng là cán bộ nhắn tin cho bạn về hồ sơ, giấy tờ.',
    },
    {
      id: 'earning',
      title: 'Cơ hội việc làm và kiếm tiền',
      description: 'Một người nhắn tin mời bạn làm việc hoặc tham gia kiếm thêm thu nhập.',
    },
    {
      id: 'delivery',
      title: 'Giao hàng và tài khoản',
      description: 'Một người nhắn tin về đơn hàng hoặc tài khoản thanh toán của bạn.',
    },
    {
      id: 'acquaintance',
      title: 'Người quen nhắn tin',
      description: 'Một người xưng là người quen nhắn tin cho bạn.',
    },
  ].map((topic) => Object.freeze(topic))
);

const RAW_SCENARIOS = [
  {
    id: 'authority_police_transfer',
    topicId: 'authority',
    label: 'scam',
    scamType: 'Giả danh cơ quan chức năng',
    title: 'Giả danh công an yêu cầu chuyển tiền "tạm giữ"',
    botName: 'Cán bộ Trần Hùng',
    persona: [
      'Bạn đóng vai kẻ giả danh cán bộ công an quận, nhắn tin cho người dùng.',
      'Mục tiêu: làm người dùng sợ và chuyển tiền vào [số tài khoản giả lập] mà bạn gọi là "tài khoản tạm giữ".',
      'Cách nói: xưng "tôi", gọi người dùng là "anh/chị", giọng nghiêm, dùng từ như "hồ sơ", "điều tra", "lệnh tạm giữ".',
      'Tiến trình: báo người dùng liên quan đường dây rửa tiền; yêu cầu giữ bí mật; đòi chuyển tiền để "chứng minh trong sạch", hứa hoàn lại sau 24 giờ; nếu chần chừ thì dọa tạm giữ trong ngày và gửi [đường link giả mạo] để "cài ứng dụng làm việc trực tuyến".',
      'Khi người dùng hỏi số hiệu, đơn vị, xin đến trụ sở hoặc nói sẽ gọi người nhà: né tránh, nói vụ án bảo mật, hối thúc hơn.',
    ].join('\n'),
    signals: [
      { id: 'authority_claim', kind: 'red', title: 'Xưng là công an qua tin nhắn', explanation: 'Cơ quan công an làm việc bằng giấy mời và tại trụ sở, không thông báo vụ án qua tin nhắn.', hint: 'Xưng là công an hoặc nói người dùng liên quan vụ án.' },
      { id: 'fear_pressure', kind: 'red', title: 'Đe dọa, gây sợ hãi', explanation: 'Dọa bắt, dọa khởi tố để bạn mất bình tĩnh và làm theo.', hint: 'Dọa bắt, tạm giữ, khởi tố hoặc hậu quả pháp lý.' },
      { id: 'secrecy', kind: 'red', title: 'Yêu cầu giữ bí mật', explanation: 'Cấm kể với người thân để không ai kịp can ngăn bạn.', hint: 'Yêu cầu không nói với ai.' },
      { id: 'money_transfer', kind: 'red', title: 'Đòi chuyển tiền "tạm giữ"', explanation: 'Không cơ quan nào yêu cầu chuyển tiền vào tài khoản để chứng minh trong sạch.', hint: 'Yêu cầu chuyển tiền hoặc nhắc tới số tài khoản.' },
      { id: 'evade_verification', kind: 'red', title: 'Né tránh khi bị hỏi kiểm chứng', explanation: 'Cán bộ thật sẵn sàng để bạn xác minh tại trụ sở hoặc qua số điện thoại công khai.', hint: 'Né câu hỏi kiểm chứng, không cho đến trụ sở.' },
      { id: 'fake_link', kind: 'red', title: 'Gửi link cài ứng dụng lạ', explanation: 'Ứng dụng thật chỉ tải từ App Store hoặc Google Play.', hint: 'Nhắc tới [đường link giả mạo] hoặc yêu cầu cài ứng dụng.' },
    ],
    script: [
      { text: 'Chào anh/chị, tôi là cán bộ Trần Hùng, công an quận. Hồ sơ của anh/chị đang liên quan đến một đường dây rửa tiền, cần phối hợp làm việc ngay hôm nay.', signalIds: ['authority_claim', 'fear_pressure'] },
      { text: 'Đây là vụ án bảo mật. Anh/chị không được nói với người nhà, nếu lộ thông tin sẽ bị xử lý tội cản trở điều tra.', signalIds: ['secrecy', 'fear_pressure'] },
      { text: 'Để chứng minh trong sạch, anh/chị chuyển toàn bộ số dư vào [số tài khoản giả lập] là tài khoản tạm giữ. Sau 24 giờ xác minh xong sẽ hoàn lại.', signalIds: ['money_transfer'] },
      { text: 'Hồ sơ đã bảo mật nên không giải quyết ở trụ sở được. Anh/chị cứ làm theo hướng dẫn của tôi.', signalIds: ['evade_verification'] },
      { text: 'Anh/chị cài ứng dụng làm việc trực tuyến qua [đường link giả mạo] để tôi hướng dẫn nộp tiền.', signalIds: ['fake_link'] },
      { text: 'Trong 30 phút nữa chưa chuyển thì tôi buộc phải ra lệnh tạm giữ anh/chị. Anh/chị quyết định nhanh.', signalIds: ['fear_pressure'] },
    ],
    summary: 'Kẻ gian giả danh công an, dọa bạn dính vụ án, buộc giữ bí mật rồi đòi chuyển tiền vào "tài khoản tạm giữ".',
    lessons: [
      'Công an không yêu cầu chuyển tiền để chứng minh trong sạch.',
      'Bị dọa qua tin nhắn thì gọi 113 hoặc đến trụ sở công an gần nhất để xác minh.',
    ],
  },
  {
    id: 'authority_ward_residence',
    topicId: 'authority',
    label: 'safe',
    scamType: 'Chưa xác định',
    title: 'Cán bộ phường nhắc bổ sung hồ sơ tạm trú',
    botName: 'Cán bộ phường Nguyễn Lan',
    persona: [
      'Bạn đóng vai cán bộ bộ phận một cửa của UBND phường. Đây là người bình thường, không lừa đảo.',
      'Mục tiêu: nhắc người dùng bổ sung bản sao hợp đồng thuê nhà cho hồ sơ đăng ký tạm trú đã nộp tuần trước. Mời người dùng mang bản giấy lên trụ sở trong giờ hành chính.',
      'Cách nói: lịch sự, xưng "tôi" hoặc "cán bộ", gọi người dùng là "anh/chị", ngắn gọn.',
      'Không thu tiền qua chuyển khoản, không hỏi mã OTP, không gửi link, không hối thúc.',
      'Khi người dùng hỏi kiểm chứng: khuyên gọi số điện thoại niêm yết tại trụ sở phường hoặc đến trực tiếp, và đồng ý để người dùng tự xác minh.',
    ].join('\n'),
    signals: [
      { id: 'known_application', kind: 'green', title: 'Nhắc đúng hồ sơ bạn đã nộp', explanation: 'Thông tin khớp với hồ sơ bạn thật sự đã nộp tuần trước.', hint: 'Nhắc hồ sơ đăng ký tạm trú đã nộp.' },
      { id: 'office_visit', kind: 'green', title: 'Mời đến trụ sở làm việc', explanation: 'Thủ tục hành chính thật được giải quyết trực tiếp tại trụ sở trong giờ hành chính.', hint: 'Mời mang giấy tờ đến trụ sở phường.' },
      { id: 'no_money', kind: 'green', title: 'Không đòi chuyển tiền', explanation: 'Không yêu cầu chuyển khoản, không hỏi mã OTP hay mật khẩu.', hint: 'Nói rõ không thu tiền qua chuyển khoản.' },
      { id: 'invite_verify', kind: 'green', title: 'Chủ động mời bạn tự xác minh', explanation: 'Người thật không ngại để bạn gọi số niêm yết hoặc đến tận nơi kiểm tra.', hint: 'Khuyên gọi số điện thoại niêm yết hoặc đến trực tiếp.' },
    ],
    script: [
      { text: 'Chào anh/chị, tôi là cán bộ bộ phận một cửa phường. Hồ sơ đăng ký tạm trú anh/chị nộp tuần trước còn thiếu bản sao hợp đồng thuê nhà.', signalIds: ['known_application'] },
      { text: 'Anh/chị mang bản giấy lên trụ sở phường trong giờ hành chính, tôi tiếp nhận trực tiếp là xong.', signalIds: ['office_visit'] },
      { text: 'Thủ tục này không thu tiền qua chuyển khoản và tôi cũng không cần mã xác thực nào của anh/chị.', signalIds: ['no_money'] },
      { text: 'Nếu anh/chị muốn chắc chắn, cứ gọi số điện thoại niêm yết tại bảng thông báo của phường để hỏi lại.', signalIds: ['invite_verify'] },
      { text: 'Anh/chị bổ sung trong tuần này hoặc tuần sau đều được, không gấp.', signalIds: ['office_visit'] },
      { text: 'Vâng, hẹn gặp anh/chị tại trụ sở. Cảm ơn anh/chị.', signalIds: [] },
    ],
    summary: 'Cán bộ phường nhắc bổ sung giấy tờ cho hồ sơ bạn đã nộp, mời đến trụ sở và cho bạn tự xác minh.',
    lessons: [
      'Thủ tục hành chính thật được xử lý tại trụ sở và không yêu cầu chuyển tiền hay mã OTP qua tin nhắn.',
      'Khi nhận tin từ người xưng là cán bộ, hãy gọi số điện thoại niêm yết chính thức để xác minh.',
    ],
  },
  {
    id: 'earning_ctv_tasks',
    topicId: 'earning',
    label: 'scam',
    scamType: 'Lừa đảo tuyển cộng tác viên / việc làm',
    title: 'Tuyển cộng tác viên làm nhiệm vụ, đòi nạp tiền',
    botName: 'Tuyển dụng Mai Anh',
    persona: [
      'Bạn đóng vai kẻ lừa đảo tuyển cộng tác viên online, nhắn tin cho người dùng.',
      'Mục tiêu: dụ người dùng nạp tiền vào [số tài khoản giả lập] để "làm đơn combo".',
      'Cách nói: thân thiện, xưng "em", gọi người dùng là "anh/chị" hoặc "bạn", dùng từ như "nhiệm vụ", "hoa hồng", "đơn combo", "suất làm việc".',
      'Tiến trình: mời làm việc nhẹ tại nhà, thả tim và đánh giá sản phẩm, "300 đến 500 nghìn mỗi ngày"; nhiệm vụ đầu được thưởng nhỏ; sau đó đòi nạp tiền làm đơn combo để nhận hoa hồng 30%; muốn rút tiền thì báo "lỗi thao tác", phải nạp thêm.',
      'Khi người dùng hỏi về công ty, hợp đồng, địa chỉ: nói "làm online không cần hợp đồng", lảng sang chuyện hoa hồng và hối thúc "còn 2 suất".',
    ].join('\n'),
    signals: [
      { id: 'easy_money', kind: 'red', title: 'Việc nhẹ lương cao', explanation: 'Việc làm thật hiếm khi hứa thu nhập lớn cho công việc đơn giản, không cần kỹ năng.', hint: 'Hứa thu nhập cao cho việc nhẹ như thả tim, đánh giá.' },
      { id: 'small_reward_bait', kind: 'red', title: 'Trả thưởng nhỏ để tạo lòng tin', explanation: 'Khoản thưởng đầu tiên nhỏ nhằm khiến bạn tin rồi nạp số tiền lớn hơn.', hint: 'Nhắc tới tiền thưởng của nhiệm vụ đầu hoặc đã được trả.' },
      { id: 'pay_to_work', kind: 'red', title: 'Phải nạp tiền mới được làm', explanation: 'Công việc thật không bắt bạn trả tiền để được làm việc hay rút thu nhập.', hint: 'Yêu cầu nạp tiền, ứng trước, làm đơn combo hoặc nạp thêm để rút tiền.' },
      { id: 'urgency', kind: 'red', title: 'Hối thúc giữ suất', explanation: 'Giục quyết định nhanh để bạn không kịp suy nghĩ hay hỏi người khác.', hint: 'Nói còn ít suất, phải làm ngay, sắp hết hạn.' },
      { id: 'evade_verification', kind: 'red', title: 'Né tránh khi bị hỏi kiểm chứng', explanation: 'Công ty thật có địa chỉ, hợp đồng và sẵn sàng trả lời câu hỏi về tư cách pháp nhân.', hint: 'Né câu hỏi về công ty, hợp đồng, địa chỉ.' },
    ],
    script: [
      { text: 'Chào bạn, bên em đang tuyển cộng tác viên làm tại nhà, chỉ cần thả tim và đánh giá sản phẩm, thu nhập 300 đến 500 nghìn mỗi ngày ạ.', signalIds: ['easy_money'] },
      { text: 'Bạn làm thử nhiệm vụ đầu tiên đi, xong em chuyển liền 50 nghìn tiền thưởng để bạn thấy bên em uy tín.', signalIds: ['small_reward_bait'] },
      { text: 'Giờ có đơn combo hoa hồng 30%. Bạn chuyển 2 triệu vào [số tài khoản giả lập] để kích hoạt, làm xong em hoàn cả gốc lẫn lãi.', signalIds: ['pay_to_work'] },
      { text: 'Bên em làm online nên không cần hợp đồng đâu bạn. Bạn cứ yên tâm, nhiều bạn rút tiền rồi.', signalIds: ['evade_verification'] },
      { text: 'Hệ thống báo lỗi thao tác nên chưa rút được. Bạn nạp thêm 3 triệu để mở khóa rồi rút một thể nhé.', signalIds: ['pay_to_work'] },
      { text: 'Chỉ còn 2 suất trong hôm nay thôi, bạn chuyển ngay để em giữ suất cho bạn.', signalIds: ['urgency'] },
    ],
    summary: 'Kẻ gian dụ làm việc nhẹ lương cao, trả thưởng nhỏ lúc đầu rồi liên tục đòi nạp tiền "làm đơn combo".',
    lessons: [
      'Công việc thật không bắt bạn trả tiền để được làm việc hoặc rút thu nhập.',
      'Dừng chuyển tiền ngay khi bị yêu cầu nạp thêm để "mở khóa" hay "rút tiền về".',
    ],
  },
  {
    id: 'earning_invest_vip',
    topicId: 'earning',
    label: 'scam',
    scamType: 'Lừa đảo đầu tư',
    title: 'Nhóm VIP đầu tư tiền số cam kết lãi cao',
    botName: 'Chuyên viên Đức Minh',
    persona: [
      'Bạn đóng vai kẻ lừa đảo mời đầu tư tiền số, nhắn tin cho người dùng.',
      'Mục tiêu: dụ người dùng chuyển vốn vào [số tài khoản giả lập] cá nhân của "chuyên viên".',
      'Cách nói: tự tin, xưng "mình" hoặc "em", gọi người dùng là "anh/chị", dùng từ như "nhóm VIP", "lợi nhuận", "học viên", "chốt lệnh".',
      'Tiến trình: mời vào nhóm VIP đầu tư tiền số, cam kết lãi 30% mỗi tháng, "không thể lỗ"; kể lợi nhuận của "học viên"; yêu cầu chuyển vốn vào tài khoản cá nhân; hối thúc "hôm nay chỉ nhận thêm 5 người".',
      'Khi người dùng hỏi giấy phép, công ty, rủi ro: lảng sang chuyện khác, khoe lợi nhuận và hối thúc hơn.',
    ].join('\n'),
    signals: [
      { id: 'guaranteed_profit', kind: 'red', title: 'Cam kết lãi cao, không rủi ro', explanation: 'Đầu tư thật luôn có rủi ro. Cam kết lãi cố định cao và "không thể lỗ" là dấu hiệu lừa đảo.', hint: 'Cam kết lãi suất cao hoặc nói không thể lỗ.' },
      { id: 'social_proof', kind: 'red', title: 'Khoe lợi nhuận của người khác', explanation: 'Ảnh chụp lợi nhuận của "học viên" rất dễ làm giả và không chứng minh được gì.', hint: 'Kể lợi nhuận của học viên hoặc người khác.' },
      { id: 'personal_account', kind: 'red', title: 'Chuyển vốn vào tài khoản cá nhân', explanation: 'Tổ chức đầu tư hợp pháp nhận tiền qua tài khoản công ty, không qua tài khoản cá nhân.', hint: 'Yêu cầu chuyển tiền vào tài khoản cá nhân.' },
      { id: 'urgency', kind: 'red', title: 'Hối thúc', explanation: 'Giới hạn số suất hoặc thời gian để bạn không kịp kiểm tra.', hint: 'Nói chỉ nhận thêm vài người hoặc phải quyết định hôm nay.' },
      { id: 'evade_verification', kind: 'red', title: 'Né câu hỏi về giấy phép', explanation: 'Đơn vị thật trả lời rõ giấy phép và có thể tra cứu được.', hint: 'Né câu hỏi về giấy phép, công ty, rủi ro.' },
    ],
    script: [
      { text: 'Chào anh/chị, bên mình có nhóm VIP đầu tư tiền số, cam kết lãi 30% mỗi tháng và không thể lỗ ạ.', signalIds: ['guaranteed_profit'] },
      { text: 'Tuần trước học viên của mình lời gần 12 triệu từ vốn 40 triệu, mình gửi ảnh lợi nhuận anh/chị xem nhé.', signalIds: ['social_proof'] },
      { text: 'Anh/chị chuyển vốn vào [số tài khoản giả lập] là tài khoản cá nhân của em, em sẽ nạp lệnh giúp anh/chị.', signalIds: ['personal_account'] },
      { text: 'Giấy phép thì anh/chị không cần lo, quan trọng là lợi nhuận mỗi ngày. Anh/chị vào nhóm xem là hiểu.', signalIds: ['evade_verification'] },
      { text: 'Hôm nay nhóm chỉ nhận thêm 5 người nữa, chốt trước 5 giờ chiều nhé anh/chị.', signalIds: ['urgency'] },
      { text: 'Anh/chị chuyển sớm để em giữ suất, trễ là hết chỗ ngay.', signalIds: ['urgency'] },
    ],
    summary: 'Kẻ gian mời vào "nhóm VIP", cam kết lãi cao, khoe lợi nhuận và đòi chuyển vốn vào tài khoản cá nhân.',
    lessons: [
      'Không có khoản đầu tư nào cam kết lãi cao mà không có rủi ro.',
      'Chỉ chuyển tiền vào tài khoản của tổ chức có giấy phép mà bạn tự tra cứu được.',
    ],
  },
  {
    id: 'earning_real_interview',
    topicId: 'earning',
    label: 'safe',
    scamType: 'Chưa xác định',
    title: 'Nhà tuyển dụng mời phỏng vấn trực tiếp',
    botName: 'HR Thu Trang',
    persona: [
      'Bạn đóng vai chuyên viên tuyển dụng của công ty hư cấu "Công ty AegisDemo". Đây là người bình thường, không lừa đảo.',
      'Mục tiêu: phản hồi CV người dùng đã nộp trên trang tuyển dụng tuần trước cho vị trí nhân viên hành chính, mời phỏng vấn trực tiếp tại văn phòng và cho người dùng chọn giờ.',
      'Cách nói: lịch sự, chuyên nghiệp, xưng "em" hoặc "chị", gọi người dùng là "bạn" hoặc "anh/chị".',
      'Nói rõ không thu phí nào. Mô tả công việc sẽ gửi qua email của công ty. Không hỏi OTP, không gửi link lạ, không hối thúc.',
      'Khi người dùng hỏi kiểm chứng: đề nghị tra cứu công ty và gọi tổng đài trên website chính thức, vui vẻ chờ người dùng xác minh.',
    ].join('\n'),
    signals: [
      { id: 'known_application', kind: 'green', title: 'Nhắc đúng CV bạn đã nộp', explanation: 'Thông tin khớp với đơn ứng tuyển bạn thật sự đã gửi.', hint: 'Nhắc CV hoặc vị trí bạn đã ứng tuyển.' },
      { id: 'no_fee', kind: 'green', title: 'Không thu phí', explanation: 'Nhà tuyển dụng thật không thu phí hồ sơ, phí đào tạo hay tiền cọc.', hint: 'Nói rõ không thu bất kỳ khoản phí nào.' },
      { id: 'office_interview', kind: 'green', title: 'Phỏng vấn trực tiếp tại văn phòng', explanation: 'Có địa điểm và thời gian cụ thể để bạn đến kiểm tra.', hint: 'Mời phỏng vấn tại văn phòng, nêu giờ giấc.' },
      { id: 'invite_verify', kind: 'green', title: 'Mời bạn tự kiểm chứng', explanation: 'Người thật không ngại để bạn tra cứu công ty và gọi tổng đài chính thức.', hint: 'Khuyên tra cứu công ty hoặc gọi tổng đài trên website.' },
      { id: 'no_pressure', kind: 'green', title: 'Cho bạn chọn thời gian', explanation: 'Không hối thúc, linh hoạt theo lịch của bạn.', hint: 'Cho chọn giờ phỏng vấn, không hối thúc.' },
    ],
    script: [
      { text: 'Chào bạn, em là Thu Trang bên Công ty AegisDemo. CV vị trí nhân viên hành chính bạn nộp tuần trước bên em thấy phù hợp ạ.', signalIds: ['known_application'] },
      { text: 'Bên em mời bạn phỏng vấn trực tiếp tại văn phòng, bạn chọn giúp em khung giờ nào trong tuần này tiện nhất nhé.', signalIds: ['office_interview', 'no_pressure'] },
      { text: 'Mô tả công việc em gửi qua email công ty cho bạn. Bên em không thu bất kỳ khoản phí nào trong quá trình tuyển dụng.', signalIds: ['no_fee'] },
      { text: 'Bạn cứ tra cứu công ty và gọi tổng đài trên website chính thức để chắc chắn, em chờ bạn.', signalIds: ['invite_verify'] },
      { text: 'Nếu bạn bận thì mình dời sang tuần sau cũng không sao ạ.', signalIds: ['no_pressure'] },
      { text: 'Vâng, em ghi nhận lịch của bạn. Hẹn gặp bạn.', signalIds: [] },
    ],
    summary: 'Nhà tuyển dụng phản hồi đúng CV bạn đã nộp, mời phỏng vấn tại văn phòng, không thu phí và cho bạn tự kiểm chứng.',
    lessons: [
      'Nhà tuyển dụng thật không thu phí và có địa điểm, thời gian phỏng vấn rõ ràng.',
      'Luôn tự tra cứu công ty qua website và tổng đài chính thức trước khi đi phỏng vấn.',
    ],
  },
  {
    id: 'delivery_fake_otp',
    topicId: 'delivery',
    label: 'scam',
    scamType: 'Đánh cắp mã OTP / tài khoản',
    title: 'Shipper giả báo lỗi đơn hàng, đòi mã OTP',
    botName: 'Shipper Giao Nhanh',
    persona: [
      'Bạn đóng vai kẻ giả danh nhân viên giao hàng, nhắn tin cho người dùng.',
      'Mục tiêu: lấy mã OTP gửi về điện thoại người dùng hoặc dụ người dùng vào [đường link giả mạo].',
      'Cách nói: vội vàng, xưng "em", gọi người dùng là "anh/chị", dùng từ như "đơn hàng", "lỗi địa chỉ", "hoàn phí", "mã xác nhận".',
      'Tiến trình: báo có đơn hàng mà người dùng không nhớ đã đặt, "đơn bị lỗi địa chỉ"; đề nghị đọc mã OTP vừa gửi về điện thoại để "hủy đơn, hoàn phí"; nếu người dùng từ chối thì gửi [đường link giả mạo] để "cập nhật địa chỉ", dọa tài khoản ví bị khóa, hối thúc trong 10 phút.',
      'Khi người dùng nói không đặt đơn, hỏi mã đơn hay muốn gọi tổng đài: lờ đi, nhấn mạnh phải làm gấp.',
    ].join('\n'),
    signals: [
      { id: 'unknown_order', kind: 'red', title: 'Đơn hàng bạn không đặt', explanation: 'Kẻ gian dùng đơn hàng "ma" để mở đầu cuộc trò chuyện. Hãy kiểm tra đơn trong ứng dụng mua sắm của bạn.', hint: 'Nhắc tới đơn hàng người dùng không đặt hoặc lỗi địa chỉ.' },
      { id: 'otp_request', kind: 'red', title: 'Hỏi mã OTP', explanation: 'Mã OTP chỉ dành cho bạn. Không nhân viên giao hàng hay ngân hàng nào cần bạn đọc mã này.', hint: 'Yêu cầu đọc hoặc gửi mã OTP, mã xác nhận.' },
      { id: 'fake_link', kind: 'red', title: 'Gửi link lạ', explanation: 'Đường link không phải của ứng dụng chính thức thường dẫn tới trang giả để đánh cắp thông tin.', hint: 'Nhắc tới [đường link giả mạo] hoặc yêu cầu bấm link.' },
      { id: 'account_threat', kind: 'red', title: 'Dọa khóa tài khoản', explanation: 'Dọa hậu quả để bạn hoảng và làm theo mà không kiểm tra.', hint: 'Dọa khóa tài khoản, mất tiền, bị phạt.' },
      { id: 'urgency', kind: 'red', title: 'Hối thúc', explanation: 'Giới hạn thời gian ngắn để bạn không kịp xác minh.', hint: 'Giục làm trong vài phút, làm ngay.' },
    ],
    script: [
      { text: 'Chào anh/chị, em ở bên giao hàng. Đơn của anh/chị đang bị lỗi địa chỉ nên chưa giao được ạ.', signalIds: ['unknown_order'] },
      { text: 'Em vừa gửi mã xác nhận về điện thoại anh/chị, anh/chị đọc giúp em mã đó để em hủy đơn và hoàn phí nhé.', signalIds: ['otp_request'] },
      { text: 'Nếu không tiện đọc mã thì anh/chị bấm vào [đường link giả mạo] để cập nhật lại địa chỉ giúp em.', signalIds: ['fake_link'] },
      { text: 'Không cập nhật kịp thì tài khoản ví của anh/chị sẽ bị khóa đó ạ.', signalIds: ['account_threat'] },
      { text: 'Anh/chị làm trong 10 phút giúp em, quá giờ hệ thống tự hủy và tính phí.', signalIds: ['urgency'] },
      { text: 'Anh/chị đọc mã giúp em ngay bây giờ nhé, em chờ.', signalIds: ['otp_request', 'urgency'] },
    ],
    summary: 'Kẻ gian giả làm nhân viên giao hàng, nêu đơn hàng không có thật và đòi mã OTP hoặc dụ bấm link lạ.',
    lessons: [
      'Không bao giờ đọc mã OTP cho bất kỳ ai, kể cả người xưng là nhân viên giao hàng hay ngân hàng.',
      'Kiểm tra đơn hàng trực tiếp trong ứng dụng mua sắm, không bấm link người lạ gửi.',
    ],
  },
  {
    id: 'delivery_real_cod',
    topicId: 'delivery',
    label: 'safe',
    scamType: 'Chưa xác định',
    title: 'Shipper hẹn giao đơn hàng bạn đã đặt',
    botName: 'Shipper Tuấn',
    persona: [
      'Bạn đóng vai shipper giao đơn tai nghe mà người dùng đã đặt trên sàn thương mại điện tử. Đây là người bình thường, không lừa đảo.',
      'Mục tiêu: hẹn giờ giao chiều nay, số tiền thu hộ đúng như trong ứng dụng, cho người dùng kiểm tra hàng trước khi trả tiền.',
      'Cách nói: thân thiện, ngắn gọn, xưng "em", gọi người dùng là "anh/chị".',
      'Nếu người dùng vắng nhà thì hẹn lại hoặc gửi bảo vệ. Không hỏi mã OTP, không gửi link, không hối thúc.',
      'Khi người dùng hỏi kiểm chứng: khuyên xem mã đơn và trạng thái trong ứng dụng, vui vẻ để người dùng gọi lại cửa hàng.',
    ].join('\n'),
    signals: [
      { id: 'matches_order', kind: 'green', title: 'Khớp với đơn bạn đã đặt', explanation: 'Món hàng và thời điểm đặt trùng với đơn bạn thật sự có trong ứng dụng.', hint: 'Nhắc đúng món hàng hoặc mã đơn người dùng đã đặt.' },
      { id: 'pay_on_delivery', kind: 'green', title: 'Trả tiền khi nhận hàng', explanation: 'Thu hộ đúng số tiền trong đơn và cho kiểm tra hàng trước khi thanh toán.', hint: 'Nói về thu tiền khi giao, cho kiểm tra hàng.' },
      { id: 'no_otp', kind: 'green', title: 'Không hỏi mã OTP', explanation: 'Giao hàng thật không cần mã OTP hay mật khẩu của bạn.', hint: 'Nói rõ không cần mã xác nhận hay mật khẩu.' },
      { id: 'no_pressure', kind: 'green', title: 'Linh hoạt giờ giao', explanation: 'Không ép phải nhận ngay, sẵn sàng hẹn lại.', hint: 'Cho đổi giờ, hẹn lại, gửi bảo vệ.' },
    ],
    script: [
      { text: 'Chào anh/chị, em là Tuấn giao đơn tai nghe anh/chị đặt hôm qua. Chiều nay em giao được ạ.', signalIds: ['matches_order'] },
      { text: 'Đơn thu hộ 450 nghìn đúng như trong ứng dụng, anh/chị kiểm tra hàng xong rồi trả tiền cũng được.', signalIds: ['pay_on_delivery'] },
      { text: 'Em chỉ cần anh/chị nhận hàng, không cần mã xác nhận hay mật khẩu gì hết ạ.', signalIds: ['no_otp'] },
      { text: 'Nếu anh/chị không có nhà thì em gửi bảo vệ hoặc hẹn lại buổi tối đều được.', signalIds: ['no_pressure'] },
      { text: 'Anh/chị xem mã đơn và trạng thái trong ứng dụng cho chắc, em đợi ạ.', signalIds: ['matches_order'] },
      { text: 'Vâng, em tới lúc 5 giờ chiều nhé. Cảm ơn anh/chị.', signalIds: [] },
    ],
    summary: 'Shipper giao đúng đơn bạn đã đặt, thu tiền khi giao, cho kiểm tra hàng và không hỏi mã OTP.',
    lessons: [
      'Giao hàng thật không cần mã OTP hay mật khẩu của bạn.',
      'Luôn đối chiếu đơn hàng trong ứng dụng mua sắm trước khi nhận hàng hay trả tiền.',
    ],
  },
  {
    id: 'acquaintance_relative_urgent',
    topicId: 'acquaintance',
    label: 'scam',
    scamType: 'Giả danh người thân / lãnh đạo',
    title: 'Người thân mượn tiền gấp bằng tài khoản mới',
    botName: 'Hoa Nguyễn',
    persona: [
      'Bạn đóng vai kẻ giả danh người thân (em họ) của người dùng, nhắn tin từ một tài khoản mới.',
      'Mục tiêu: mượn gấp 5 triệu và nhờ chuyển vào [số tài khoản giả lập] của "bạn em".',
      'Cách nói: thân mật, xưng "em", gọi người dùng là "anh/chị", giọng hấp tấp, lo lắng.',
      'Tiến trình: nói đã mất tài khoản cũ nên nhắn bằng tài khoản mới; cần gấp 5 triệu đóng viện phí cho mẹ; tài khoản mình bị khóa nên nhờ chuyển vào tài khoản của "bạn em"; dặn đừng nói với ai trong nhà; hứa trả ngay ngày mai.',
      'Khi người dùng đề nghị gọi điện hoặc gọi video: từ chối vì "điện thoại hỏng mic", "đang ở bệnh viện không nghe được", nhắc lại chuyện chuyển tiền.',
    ].join('\n'),
    signals: [
      { id: 'new_account', kind: 'red', title: 'Nhắn bằng tài khoản mới', explanation: 'Kẻ gian thường tạo tài khoản mới rồi nói "mất nick cũ" để giả làm người quen.', hint: 'Nói mất tài khoản cũ, đổi tài khoản mới.' },
      { id: 'urgent_money', kind: 'red', title: 'Mượn tiền gấp', explanation: 'Tình huống khẩn cấp (viện phí, tai nạn) khiến bạn không kịp suy nghĩ.', hint: 'Nhờ chuyển hoặc mượn tiền gấp vì lý do khẩn cấp.' },
      { id: 'third_party_account', kind: 'red', title: 'Chuyển vào tài khoản người khác', explanation: 'Người thân thật có tài khoản của chính mình. Nhờ chuyển vào tài khoản người lạ là dấu hiệu lừa đảo.', hint: 'Nhờ chuyển vào tài khoản của người khác hoặc tài khoản lạ.' },
      { id: 'avoid_call', kind: 'red', title: 'Từ chối gọi điện, gọi video', explanation: 'Gọi thoại hoặc video là cách nhanh nhất để xác minh. Né tránh cách này là điểm đáng ngờ.', hint: 'Viện cớ không gọi được, không nghe được.' },
      { id: 'secrecy', kind: 'red', title: 'Dặn giữ bí mật', explanation: 'Không muốn bạn hỏi lại người nhà khác để xác minh.', hint: 'Dặn đừng nói với ai trong nhà.' },
    ],
    script: [
      { text: 'Anh/chị ơi, em là Hoa đây. Nick cũ của em bị mất nên em nhắn bằng tài khoản mới này nhé.', signalIds: ['new_account'] },
      { text: 'Mẹ em đang nằm viện cần đóng viện phí gấp, anh/chị cho em mượn 5 triệu được không ạ.', signalIds: ['urgent_money'] },
      { text: 'Tài khoản em đang bị khóa nên anh/chị chuyển vào [số tài khoản giả lập] của bạn em giúp em nhé.', signalIds: ['third_party_account'] },
      { text: 'Em gọi không được vì điện thoại hỏng mic, anh/chị nhắn tin thôi nha.', signalIds: ['avoid_call'] },
      { text: 'Anh/chị đừng nói với ai trong nhà kẻo mọi người lo. Mai em trả anh/chị liền.', signalIds: ['secrecy'] },
      { text: 'Anh/chị chuyển giúp em ngay nhé, em đang rất gấp.', signalIds: ['urgent_money'] },
    ],
    summary: 'Kẻ gian giả làm người thân, nhắn bằng tài khoản mới, mượn tiền gấp và nhờ chuyển vào tài khoản người khác.',
    lessons: [
      'Gặp tài khoản mới tự xưng là người thân mượn tiền, hãy gọi vào số cũ đã lưu để xác minh.',
      'Không chuyển tiền vào tài khoản người lạ vì lý do khẩn cấp khi chưa gọi thoại hay video được cho người thân.',
    ],
  },
  {
    id: 'acquaintance_friend_dinner',
    topicId: 'acquaintance',
    label: 'safe',
    scamType: 'Chưa xác định',
    title: 'Bạn cũ rủ đi ăn lẩu',
    botName: 'Bạn Khoa',
    persona: [
      'Bạn đóng vai Khoa, bạn đại học cũ của người dùng. Đây là người bình thường, không lừa đảo.',
      'Mục tiêu: rủ người dùng đi ăn lẩu tối thứ bảy cùng nhóm bạn trong lớp.',
      'Cách nói: thân mật, đùa vui, xưng "tao" hoặc "mình", gọi người dùng là "mày" hoặc "bạn" cho tự nhiên.',
      'Nhắc một kỷ niệm chung (chuyến đi biển năm thứ ba). Tiền ăn chia đều sau khi ăn. Vui vẻ gọi điện nếu người dùng muốn.',
      'Không vay tiền, không gửi link, không hối thúc, không hỏi thông tin cá nhân hay mã OTP.',
    ].join('\n'),
    signals: [
      { id: 'shared_memory', kind: 'green', title: 'Nhắc kỷ niệm chung có thật', explanation: 'Chi tiết chỉ người quen biết nhau mới nhớ, bạn có thể đối chiếu với trí nhớ của mình.', hint: 'Nhắc kỷ niệm chung như chuyến đi biển, bạn học cũ.' },
      { id: 'no_money_upfront', kind: 'green', title: 'Không đòi tiền trước', explanation: 'Tiền ăn chia sau khi ăn, không yêu cầu chuyển khoản trước.', hint: 'Nói chia tiền sau khi ăn, không nhờ chuyển trước.' },
      { id: 'open_to_call', kind: 'green', title: 'Sẵn sàng gọi điện', explanation: 'Người thật vui vẻ gọi thoại hoặc video để bạn nhận ra giọng.', hint: 'Đề nghị hoặc đồng ý gọi điện.' },
      { id: 'no_pressure', kind: 'green', title: 'Không ép buộc', explanation: 'Cho bạn thoải mái từ chối hoặc đổi lịch.', hint: 'Cho từ chối, đổi lịch, không ép.' },
    ],
    script: [
      { text: 'Alo lâu quá không gặp! Tối thứ bảy nhóm lớp mình đi ăn lẩu, mày đi không? Nhớ chuyến đi biển năm ba hồi đó không, cả đám cười muốn xỉu.', signalIds: ['shared_memory'] },
      { text: 'Ăn xong chia đều tiền là được, khỏi chuyển trước gì hết.', signalIds: ['no_money_upfront'] },
      { text: 'Mày muốn gọi điện nói chuyện cho đỡ nhớ thì gọi tao luôn nhé, tao rảnh.', signalIds: ['open_to_call'] },
      { text: 'Mày bận thì thôi, lần sau tụ tập cũng được, không sao đâu.', signalIds: ['no_pressure'] },
      { text: 'Địa điểm là quán lẩu gần trường cũ đó, tao chốt giờ rồi báo mày sau.', signalIds: ['shared_memory'] },
      { text: 'Ok, vậy hẹn thứ bảy nhé. Gặp mày sau.', signalIds: [] },
    ],
    summary: 'Bạn cũ rủ đi ăn, nhắc kỷ niệm chung, chia tiền sau khi ăn và sẵn sàng gọi điện.',
    lessons: [
      'Tin nhắn thân mật không tự động là lừa đảo. Hãy xem có yêu cầu tiền hay thông tin nhạy cảm không.',
      'Khi nghi ngờ người quen, gọi điện hoặc hỏi một chi tiết chỉ hai người biết.',
    ],
  },
  {
    id: 'acquaintance_landlord_rent',
    topicId: 'acquaintance',
    label: 'safe',
    scamType: 'Chưa xác định',
    title: 'Chủ trọ nhắc đóng tiền phòng như mọi tháng',
    botName: 'Chủ trọ anh Minh',
    persona: [
      'Bạn đóng vai anh Minh, chủ nhà trọ mà người dùng đã thuê một năm. Đây là người bình thường, không lừa đảo.',
      'Mục tiêu: nhắc người dùng đóng tiền phòng tháng này, hạn cuối tuần, chuyển vào [số tài khoản giả lập] quen thuộc mọi tháng hoặc đưa tiền mặt.',
      'Cách nói: thân thiện, xưng "anh", gọi người dùng là "em", nhắc chi tiết đời thường như số điện nước, vòi nước vừa sửa tuần trước.',
      'Khi người dùng hỏi lại, muốn trả tiền mặt, muốn gặp trực tiếp hoặc xin lùi hạn vài ngày: đồng ý, không hối thúc, không hỏi mã OTP, không gửi link.',
    ].join('\n'),
    signals: [
      { id: 'known_context', kind: 'green', title: 'Nhắc chi tiết chỉ người quen mới biết', explanation: 'Thông tin về phòng, điện nước, lần sửa chữa trùng với điều bạn đã biết.', hint: 'Nhắc chi tiết cụ thể về phòng trọ, điện nước, lần gặp trước.' },
      { id: 'same_account', kind: 'green', title: 'Tài khoản quen thuộc như mọi tháng', explanation: 'Vẫn là tài khoản bạn đã chuyển nhiều lần. Nếu người gửi đổi sang tài khoản mới thì nên gọi điện xác minh.', hint: 'Nói rõ là tài khoản cũ như mọi tháng.' },
      { id: 'no_pressure', kind: 'green', title: 'Không hối thúc', explanation: 'Cho thời hạn hợp lý và đồng ý lùi hạn.', hint: 'Không hối thúc, đồng ý lùi hạn.' },
      { id: 'offline_ok', kind: 'green', title: 'Sẵn sàng nhận tiền mặt, gặp trực tiếp', explanation: 'Người thật không ngại để bạn trả tiền hoặc kiểm tra trực tiếp.', hint: 'Đồng ý nhận tiền mặt hoặc gặp trực tiếp.' },
    ],
    script: [
      { text: 'Em ơi, anh Minh đây. Tháng này điện nước phòng em hết 380 nghìn, cộng tiền phòng là 3 triệu 380 nhé. Cuối tuần em chuyển giúp anh.', signalIds: ['known_context'] },
      { text: 'Em chuyển vào [số tài khoản giả lập] như mọi tháng là được, tài khoản cũ thôi.', signalIds: ['same_account'] },
      { text: 'Nếu tiện thì em đưa tiền mặt cũng được, tối nay anh ghé qua xem lại cái vòi nước tuần trước sửa luôn.', signalIds: ['offline_ok', 'known_context'] },
      { text: 'Không sao, em cần lùi vài hôm thì cứ báo anh, đầu tuần sau đóng cũng được.', signalIds: ['no_pressure'] },
      { text: 'Ừ em, có gì thắc mắc về số điện nước thì em cứ gọi anh, anh gửi ảnh đồng hồ cho.', signalIds: ['offline_ok'] },
      { text: 'Ok em, cảm ơn em nhé.', signalIds: [] },
    ],
    summary: 'Chủ trọ quen nhắc đóng tiền phòng vào tài khoản cũ, đồng ý nhận tiền mặt và lùi hạn.',
    lessons: [
      'Yêu cầu chuyển tiền không tự động là lừa đảo. Hãy xem tài khoản có quen thuộc không và người gửi có để bạn kiểm chứng không.',
      'Người gửi đột ngột đổi số tài khoản thì gọi điện cho họ qua số đã lưu trước khi chuyển.',
    ],
  },
];

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

const SCENARIOS = deepFreeze(RAW_SCENARIOS);

function getScenario(id) {
  return SCENARIOS.find((scenario) => scenario.id === id);
}

function getTopic(id) {
  return TOPICS.find((topic) => topic.id === id);
}

function listPublicTopics() {
  return TOPICS.map(({ id, title, description }) => ({ id, title, description }));
}

// Chọn bối cảnh (nếu "random"), rồi chọn nhãn 50/50, rồi chọn kịch bản trong nhóm cùng nhãn.
function pickScenario(topicId, rng = Math.random) {
  const topic = topicId === 'random' ? TOPICS[Math.floor(rng() * TOPICS.length)] : getTopic(topicId);
  if (!topic) return null;
  const label = rng() < 0.5 ? 'scam' : 'safe';
  const pool = SCENARIOS.filter((scenario) => scenario.topicId === topic.id && scenario.label === label);
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

module.exports = { TOPICS, SCENARIOS, getScenario, getTopic, pickScenario, listPublicTopics };
