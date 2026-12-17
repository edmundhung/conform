export const messages = {
	en: {
		email: 'Email',
		tickets: 'Tickets',
		each: 'each',
		total: 'Total',
		reserve: 'Reserve tickets',
		tryTickets:
			'The schema allows up to five tickets. What if the server only has three left?',
		pending: 'Checking…',
		invalidEmail: 'Enter a valid email address.',
		invalidCount: 'Enter a whole number from 1 to 5.',
		availability: 'Only 3 tickets left. Try 3 or fewer.',
		success: 'Success! Demo reservation confirmed.',
		note: 'Demo only. No bookings or emails.',
	},
	ja: {
		email: 'メールアドレス',
		tickets: 'チケット枚数',
		each: '/ 枚',
		total: '合計',
		reserve: 'チケットを予約',
		tryTickets:
			'スキーマでは5枚まで予約できます。サーバーに3枚しか残っていないとどうなるでしょうか？',
		pending: '確認中…',
		invalidEmail: '有効なメールアドレスを入力してください。',
		invalidCount: '1 から 5 までの整数を入力してください。',
		availability: '残り 3 枚です。枚数を減らしてください。',
		success: 'デモの予約に成功しました！',
		note: 'デモのため、実際の予約やメール送信は行いません。',
	},
};

export type TicketCopy = typeof messages.en;
