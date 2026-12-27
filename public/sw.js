self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Grow Wealth Research', {
      body: 'Your desk has an update. Sign in to review it.',
      icon: '/brand/mark.png',
      tag: 'desk',
      renotify: true,
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/login'))
})
