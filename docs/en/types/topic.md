# Event queue (topic)

A queue of events, as in Kafka: in which partition each event is, and how far each group has read. Use it to explain order, keys and lag.

- [A first topic](#a-first-topic)
- [Lines of a topic](#lines-of-a-topic)
- [Keys and partitions](#keys-and-partitions)
- [Groups that stop](#groups-that-stop)
- [Traps](#traps)

## A first topic

```oak
topic orders "Orders" format 4
partitions 3 [key: customer]
event Ana "created" [partition: 0, offset: 0]
event Beto "created" [partition: 1, offset: 0]
event Ana "paid" [partition: 0, offset: 1]
event Caro "created" [partition: 2, offset: 0]
group mail "Mail" [committed: [2, 1, 1]]
group reports "Reports" [committed: [1, 0, 1]]
```

![Three partitions with their events, and two groups; the reports are two events behind](../../images/en/type-topic.svg)

## Lines of a topic

| Line | What it is |
|---|---|
| `topic id "Title" format 4` | the first line; it needs `format 3` or higher |
| `partitions 3 [key: customer]` | how many there are, and what the key means |
| `event Ana "created" [partition: 0, offset: 1]` | an event: its key, its text and, if you want, its place |
| `group mail "Mail" [committed: [2, 1, 1]]` | who reads, and the next event that it will read in each partition |
| `animate` | the events travel to their places and the groups read them |

| Field of a group | What it says |
|---|---|
| `committed` | one number for each partition: where the group is |
| `pace` | the time that the group takes for each event: `500ms` |
| `stop` | when the group stops |
| `back` | when it comes back |

## Keys and partitions

- Without `partition`, the key decides, with the same count that Kafka uses. So the events of one customer stay together and in order.
- An event can have no key: `event "health check"`. Without a partition, four of these go to one partition, then four to the next one.
- Without `offset`, each event takes the next place of its partition.
- The order is kept only inside each partition. To read does not delete.

## Groups that stop

A group can stop and come back. While it is off, it falls behind; then it reads all that it missed. The table below the partitions counts the delay.

```oak animated
topic orders "Orders" format 4
partitions 3 [key: customer]
event Ana "created"
event Beto "created"
event Caro "created"
event Ana "paid"
event Dani "created"
event Beto "paid"
event Ana "sent"
event Caro "paid"
event "health check" [partition: 2]
group mail "Mail" [pace: 500ms]
group reports "Reports" [pace: 900ms, stop: 1800ms, back: 5200ms]

animate
```

![Events fly from the producer to their partitions; the mail group follows them, the reports group stops and then catches up](../../images/en/type-topic-play.svg)

## Traps

- A topic has no connections: there is no `->`.
- A partition counts from 0. A topic takes up to 12 partitions, 200 events and 6 groups.

```oak invalid
topic orders "Orders" format 4
partitions 2
event Ana "created" [partition: 2]
```

```text
3:33 That partition does not exist: they go from 0 to 1.
```
